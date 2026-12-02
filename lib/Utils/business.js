import { Boom } from '@hapi/boom';
import { createHash } from 'crypto';
import { createWriteStream, promises as fs } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import {
    getBinaryNodeChild,
    getBinaryNodeChildren,
    getBinaryNodeChildString
} from '../WABinary/index.js';
import { generateMessageIDV2 } from './generics.js';
import { getStream, getUrlFromDirectPath } from './messages-media.js';

const AVAILABILITY_VALUES = {
    IN_STOCK: 'in stock',
    OUT_OF_STOCK: 'out of stock',
    UNKNOWN: 'unknown'
};

const REVIEW_STATUS = {
    APPROVED: 'APPROVED',
    REJECTED: 'REJECTED',
    PENDING: 'PENDING',
    NOT_REVIEWED: 'NOT_REVIEWED',
    WAITING_FOR_REVIEW: 'WAITING_FOR_REVIEW'
};

const COMPLIANCE_CATEGORY = {
    COUNTRY_ORIGIN_EXEMPT: 'COUNTRY_ORIGIN_EXEMPT',
    COUNTRY_ORIGIN_REQUIRED: 'COUNTRY_ORIGIN_REQUIRED'
};

export const parseCatalogNode = (node) => {
    const catalogNode = getBinaryNodeChild(node, 'product_catalog');
    if (!catalogNode) {
        return { products: [], nextPageCursor: undefined };
    }
    const products = getBinaryNodeChildren(catalogNode, 'product').map(parseProductNode);
    const paging = getBinaryNodeChild(catalogNode, 'paging');
    return {
        products,
        nextPageCursor: paging ? getBinaryNodeChildString(paging, 'after') : undefined
    };
};

export const parseCollectionsNode = (node) => {
    const collectionsNode = getBinaryNodeChild(node, 'collections');
    if (!collectionsNode) {
        return { collections: [] };
    }
    const collections = getBinaryNodeChildren(collectionsNode, 'collection').map((collectionNode) => {
        const id = getBinaryNodeChildString(collectionNode, 'id');
        const name = getBinaryNodeChildString(collectionNode, 'name');
        const products = getBinaryNodeChildren(collectionNode, 'product').map(parseProductNode);
        return {
            id,
            name,
            products,
            status: parseStatusInfo(collectionNode)
        };
    });
    return { collections };
};

export const parseOrderDetailsNode = (node) => {
    const orderNode = getBinaryNodeChild(node, 'order');
    if (!orderNode) {
        return { price: { total: 0, currency: '' }, products: [] };
    }
    const products = getBinaryNodeChildren(orderNode, 'product').map((productNode) => {
        const imageNode = getBinaryNodeChild(productNode, 'image');
        return {
            id: getBinaryNodeChildString(productNode, 'id'),
            name: getBinaryNodeChildString(productNode, 'name'),
            imageUrl: getBinaryNodeChildString(imageNode, 'url'),
            price: +getBinaryNodeChildString(productNode, 'price'),
            currency: getBinaryNodeChildString(productNode, 'currency'),
            quantity: +getBinaryNodeChildString(productNode, 'quantity'),
            retailerId: getBinaryNodeChildString(productNode, 'retailer_id'),
            url: getBinaryNodeChildString(productNode, 'url')
        };
    });
    const priceNode = getBinaryNodeChild(orderNode, 'price');
    const orderDetails = {
        price: {
            total: +getBinaryNodeChildString(priceNode, 'total'),
            currency: getBinaryNodeChildString(priceNode, 'currency')
        },
        products
    };
    return orderDetails;
};

export const toProductNode = (productId, product) => {
    const attrs = {};
    const content = [];

    if (typeof productId !== 'undefined') {
        content.push({ tag: 'id', attrs: {}, content: Buffer.from(productId) });
    }
    if (typeof product.name !== 'undefined') {
        content.push({ tag: 'name', attrs: {}, content: Buffer.from(product.name) });
    }
    if (typeof product.description !== 'undefined') {
        content.push({ tag: 'description', attrs: {}, content: Buffer.from(product.description) });
    }
    if (typeof product.retailerId !== 'undefined') {
        content.push({ tag: 'retailer_id', attrs: {}, content: Buffer.from(product.retailerId) });
    }
    if (typeof product.url !== 'undefined') {
        content.push({ tag: 'url', attrs: {}, content: Buffer.from(product.url) });
    }
    if (Array.isArray(product.images) && product.images.length) {
        content.push({
            tag: 'media',
            attrs: {},
            content: product.images.map((img) => {
                if (!('url' in img)) {
                    throw new Boom('Expected img for product to already be uploaded', { statusCode: 400 });
                }
                return {
                    tag: 'image',
                    attrs: {},
                    content: [
                        { tag: 'url', attrs: {}, content: Buffer.from(img.url.toString()) }
                    ]
                };
            })
        });
    }
    if (typeof product.price !== 'undefined') {
        content.push({ tag: 'price', attrs: {}, content: Buffer.from(product.price.toString()) });
    }
    if (typeof product.currency !== 'undefined') {
        content.push({ tag: 'currency', attrs: {}, content: Buffer.from(product.currency) });
    }
    if ('originCountryCode' in product) {
        if (typeof product.originCountryCode === 'undefined') {
            attrs['compliance_category'] = COMPLIANCE_CATEGORY.COUNTRY_ORIGIN_EXEMPT;
        } else {
            content.push({
                tag: 'compliance_info',
                attrs: {},
                content: [
                    {
                        tag: 'country_code_origin',
                        attrs: {},
                        content: Buffer.from(product.originCountryCode)
                    }
                ]
            });
        }
    }
    if (typeof product.isHidden !== 'undefined') {
        attrs['is_hidden'] = product.isHidden.toString();
    }
    if (typeof product.availability !== 'undefined') {
        content.push({
            tag: 'availability',
            attrs: {},
            content: Buffer.from(product.availability)
        });
    }
    if (typeof product.salePrice !== 'undefined') {
        content.push({
            tag: 'sale_price',
            attrs: {},
            content: Buffer.from(product.salePrice.toString())
        });
    }
    if (typeof product.maxAvailable !== 'undefined') {
        content.push({
            tag: 'max_available',
            attrs: {},
            content: Buffer.from(product.maxAvailable.toString())
        });
    }
    if (typeof product.quantity !== 'undefined') {
        content.push({
            tag: 'quantity',
            attrs: {},
            content: Buffer.from(product.quantity.toString())
        });
    }
    if (typeof product.sequenceId !== 'undefined') {
        content.push({
            tag: 'sequence_id',
            attrs: {},
            content: Buffer.from(product.sequenceId.toString())
        });
    }

    return { tag: 'product', attrs, content };
};

export const parseProductNode = (productNode) => {
    const isHidden = productNode.attrs.is_hidden === 'true';
    const id = getBinaryNodeChildString(productNode, 'id');
    const mediaNode = getBinaryNodeChild(productNode, 'media');
    const statusInfoNode = getBinaryNodeChild(productNode, 'status_info');
    const complianceNode = getBinaryNodeChild(productNode, 'compliance_info');
    const originCountryNode = getBinaryNodeChild(complianceNode, 'country_code_origin');

    const product = {
        id,
        imageUrls: parseImageUrls(mediaNode),
        reviewStatus: {
            whatsapp: getBinaryNodeChildString(statusInfoNode, 'status') || REVIEW_STATUS.NOT_REVIEWED,
            canAppeal:
                getBinaryNodeChildString(statusInfoNode, 'can_appeal') === 'true' ||
                !!statusInfoNode?.attrs?.can_appeal
        },
        availability:
            getBinaryNodeChildString(productNode, 'availability') || AVAILABILITY_VALUES.IN_STOCK,
        name: getBinaryNodeChildString(productNode, 'name'),
        retailerId: getBinaryNodeChildString(productNode, 'retailer_id'),
        url: getBinaryNodeChildString(productNode, 'url'),
        description: getBinaryNodeChildString(productNode, 'description'),
        price: +getBinaryNodeChildString(productNode, 'price'),
        salePrice: getBinaryNodeChildString(productNode, 'sale_price')
            ? +getBinaryNodeChildString(productNode, 'sale_price')
            : undefined,
        maxAvailable: getBinaryNodeChildString(productNode, 'max_available')
            ? +getBinaryNodeChildString(productNode, 'max_available')
            : undefined,
        quantity: getBinaryNodeChildString(productNode, 'quantity')
            ? +getBinaryNodeChildString(productNode, 'quantity')
            : undefined,
        currency: getBinaryNodeChildString(productNode, 'currency'),
        originCountryCode: originCountryNode
            ? getBinaryNodeChildString(originCountryNode, 'code')
            : productNode.attrs.compliance_category === COMPLIANCE_CATEGORY.COUNTRY_ORIGIN_EXEMPT
              ? undefined
              : null,
        isHidden
    };

    return product;
};

export async function uploadingNecessaryImagesOfProduct(product, waUploadToServer, timeoutMs = 30000) {
    product = {
        ...product,
        images: product.images
            ? await uploadingNecessaryImages(product.images, waUploadToServer, timeoutMs)
            : product.images
    };
    return product;
}

export const uploadingNecessaryImages = async (images, waUploadToServer, timeoutMs = 30000) => {
    const results = await Promise.all(
        images.map(async (img) => {
            if ('url' in img) {
                const url = img.url.toString();
                if (url.includes('.whatsapp.net')) {
                    return { url };
                }
            }
            const { stream } = await getStream(img);
            const hasher = createHash('sha256');
            const filePath = join(tmpdir(), 'img' + generateMessageIDV2());
            const encFileWriteStream = createWriteStream(filePath);
            for await (const block of stream) {
                hasher.update(block);
                encFileWriteStream.write(block);
            }
            const sha = hasher.digest('base64');
            const { directPath } = await waUploadToServer(filePath, {
                mediaType: 'product-catalog-image',
                fileEncSha256B64: sha,
                timeoutMs
            });
            await fs.unlink(filePath).catch((err) => console.log('Error deleting temp file ', err));
            return { url: getUrlFromDirectPath(directPath) };
        })
    );
    return results;
};

const parseImageUrls = (mediaNode) => {
    const imgNode = getBinaryNodeChild(mediaNode, 'image');
    return {
        requested: getBinaryNodeChildString(imgNode, 'request_image_url'),
        original: getBinaryNodeChildString(imgNode, 'original_image_url')
    };
};

const parseStatusInfo = (mediaNode) => {
    const node = getBinaryNodeChild(mediaNode, 'status_info');
    return {
        status: getBinaryNodeChildString(node, 'status') || REVIEW_STATUS.NOT_REVIEWED,
        canAppeal:
            getBinaryNodeChildString(node, 'can_appeal') === 'true' ||
            !!node?.attrs?.can_appeal
    };
};

export const toCollectionNode = (collectionId, collection) => {
    const attrs = {};
    const content = [];

    if (typeof collectionId !== 'undefined') {
        content.push({ tag: 'id', attrs: {}, content: Buffer.from(collectionId) });
    }
    if (typeof collection.name !== 'undefined') {
        content.push({ tag: 'name', attrs: {}, content: Buffer.from(collection.name) });
    }
    if (Array.isArray(collection.products) && collection.products.length) {
        for (const product of collection.products) {
            content.push(toProductNode(product.id, product));
        }
    }
    return { tag: 'collection', attrs, content };
};

export const parseCollectionNode = (collectionNode) => {
    const id = getBinaryNodeChildString(collectionNode, 'id');
    const name = getBinaryNodeChildString(collectionNode, 'name');
    const products = getBinaryNodeChildren(collectionNode, 'product').map(parseProductNode);
    return {
        id,
        name,
        products,
        status: parseStatusInfo(collectionNode)
    };
};

export const parseProductCatalogNode = (catalogNode) => {
    const products = getBinaryNodeChildren(catalogNode, 'product').map(parseProductNode);
    const paging = getBinaryNodeChild(catalogNode, 'paging');
    return {
        products,
        nextPageCursor: paging ? getBinaryNodeChildString(paging, 'after') : undefined
    };
};

export const parseProductNodeSafe = (productNode) => {
    try {
        return parseProductNode(productNode);
    } catch {
        return null;
    }
};

export const parseOrderDetailsNodeSafe = (node) => {
    try {
        return parseOrderDetailsNode(node);
    } catch {
        return { price: { total: 0, currency: '' }, products: [] };
    }
};

export const isProductHidden = (product) => product?.isHidden === true;

export const isProductAvailable = (product) =>
    product?.availability === AVAILABILITY_VALUES.IN_STOCK;

export const isProductApproved = (product) =>
    product?.reviewStatus?.whatsapp === REVIEW_STATUS.APPROVED;

export const isProductRejected = (product) =>
    product?.reviewStatus?.whatsapp === REVIEW_STATUS.REJECTED;

export const isProductPending = (product) =>
    product?.reviewStatus?.whatsapp === REVIEW_STATUS.PENDING ||
    product?.reviewStatus?.whatsapp === REVIEW_STATUS.WAITING_FOR_REVIEW;

export const getProductPrice = (product) => ({
    price: product?.price ?? 0,
    salePrice: product?.salePrice ?? null,
    currency: product?.currency ?? null,
    discount:
        product?.salePrice && product?.price
            ? Math.max(0, product.price - product.salePrice)
            : 0
});

export const getOrderTotal = (orderDetails) => ({
    total: orderDetails?.price?.total ?? 0,
    currency: orderDetails?.price?.currency ?? null,
    itemCount: orderDetails?.products?.length ?? 0
});

export default {
    parseCatalogNode,
    parseCollectionsNode,
    parseOrderDetailsNode,
    toProductNode,
    parseProductNode,
    uploadingNecessaryImagesOfProduct,
    uploadingNecessaryImages,
    toCollectionNode,
    parseCollectionNode,
    parseProductCatalogNode,
    parseProductNodeSafe,
    parseOrderDetailsNodeSafe,
    isProductHidden,
    isProductAvailable,
    isProductApproved,
    isProductRejected,
    isProductPending,
    getProductPrice,
    getOrderTotal,
    AVAILABILITY_VALUES,
    REVIEW_STATUS,
    COMPLIANCE_CATEGORY
};
