const requireText = (value, label) => {
    if (typeof value !== 'string' || !value.trim()) throw new TypeError(`${label} wajib berupa string non-empty`);
    return value.trim();
};

const requireArray = (value, label, { min = 1, max = 10 } = {}) => {
    if (!Array.isArray(value) || value.length < min || value.length > max) {
        throw new RangeError(`${label} harus berupa array dengan ${min}-${max} item`);
    }
    return value;
};

const requireObject = (value, label) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
        throw new TypeError(`${label} harus berupa object`);
    }
    return value;
};

const jsonButton = (name, params) => ({ name, buttonParamsJson: JSON.stringify(params) });

const isValidUrl = (url) => {
    try {
        return ['http:', 'https:'].includes(new URL(url).protocol);
    } catch {
        return false;
    }
};

const isValidPhone = (phone) => /^\+?[0-9][0-9 ()-]{5,19}$/.test(phone);

const ensureMedia = async (type, source, options) => {
    const { prepareWAMessageMedia } = await import('./messages.js');
    const media = await prepareWAMessageMedia({ [type]: source }, options);
    return media;
};

export const generateInteractiveButtonMessage = async (content, options) => {
    const { proto } = await import('../../WAProto/index.js');
    requireText(content.body, 'body');
    requireArray(content.buttons, 'buttons', { min: 1, max: 3 });

    const buttons = content.buttons.map((btn, idx) => ({
        buttonId: btn.buttonId || `btn-${idx}`,
        buttonText: { displayText: requireText(btn.displayText, `buttons[${idx}].displayText`) },
        type: proto.Message.ButtonsMessage.Button.Type.RESPONSE
    }));

    const buttonsMessage = {
        contentText: content.body,
        footerText: content.footer || '',
        buttons,
        headerType: proto.Message.ButtonsMessage.HeaderType.EMPTY
    };

    if (content.headerImage && options) {
        const media = await ensureMedia('image', content.headerImage, options);
        buttonsMessage.imageMessage = media.imageMessage;
        buttonsMessage.headerType = proto.Message.ButtonsMessage.HeaderType.IMAGE;
    } else if (content.headerVideo && options) {
        const media = await ensureMedia('video', content.headerVideo, options);
        buttonsMessage.videoMessage = media.videoMessage;
        buttonsMessage.headerType = proto.Message.ButtonsMessage.HeaderType.VIDEO;
    } else if (content.headerDocument && options) {
        const media = await ensureMedia(
            'document',
            {
                ...(typeof content.headerDocument === 'object'
                    ? content.headerDocument
                    : { url: content.headerDocument }),
                mimetype: 'application/pdf',
                fileName: content.headerDocument.filename || 'document.pdf'
            },
            options
        );
        buttonsMessage.documentMessage = media.documentMessage;
        buttonsMessage.headerType = proto.Message.ButtonsMessage.HeaderType.DOCUMENT;
    } else if (content.headerLocation) {
        const loc = content.headerLocation;
        buttonsMessage.locationMessage = {
            degreesLatitude: loc.latitude,
            degreesLongitude: loc.longitude,
            name: loc.name,
            address: loc.address
        };
        buttonsMessage.headerType = proto.Message.ButtonsMessage.HeaderType.LOCATION;
    } else if (content.title) {
        buttonsMessage.text = content.title;
        buttonsMessage.headerType = proto.Message.ButtonsMessage.HeaderType.TEXT;
    }

    return { buttonsMessage };
};

export const generateInteractiveListMessage = (content) => {
    requireObject(content, 'content');
    requireText(content.title, 'title');
    requireText(content.buttonText, 'buttonText');
    requireArray(content.sections, 'sections', { min: 1, max: 10 });

    const sections = content.sections.map((section, sectionIndex) => ({
        title: section.title || '',
        rows: requireArray(section.rows, `sections[${sectionIndex}].rows`, { min: 1, max: 10 }).map((row, rowIndex) => ({
            rowId: requireText(row.rowId, `sections[${sectionIndex}].rows[${rowIndex}].rowId`),
            title: requireText(row.title, `sections[${sectionIndex}].rows[${rowIndex}].title`),
            description: row.description || ''
        }))
    }));

    return {
        listMessage: {
            title: content.title,
            description: content.description || '',
            buttonText: content.buttonText,
            footerText: content.footer || '',
            listType: 1,
            sections
        }
    };
};

export const generateTemplateMessage = async (content, options) => {
    requireText(content.body, 'body');
    requireArray(content.buttons, 'buttons', { min: 1, max: 10 });

    const hydratedButtons = content.buttons.map((btn, idx) => {
        const hydratedBtn = { index: btn.index ?? idx };

        if (btn.quickReplyButton) {
            hydratedBtn.quickReplyButton = {
                displayText: requireText(btn.quickReplyButton.displayText, `buttons[${idx}].quickReplyButton.displayText`),
                id: requireText(btn.quickReplyButton.id, `buttons[${idx}].quickReplyButton.id`)
            };
        } else if (btn.urlButton) {
            const url = requireText(btn.urlButton.url, `buttons[${idx}].urlButton.url`);
            if (!isValidUrl(url)) throw new TypeError(`buttons[${idx}].urlButton.url harus URL http/https valid`);
            hydratedBtn.urlButton = {
                displayText: requireText(btn.urlButton.displayText, `buttons[${idx}].urlButton.displayText`),
                url
            };
        } else if (btn.callButton) {
            const phoneNumber = requireText(btn.callButton.phoneNumber, `buttons[${idx}].callButton.phoneNumber`);
            if (!isValidPhone(phoneNumber)) throw new TypeError(`buttons[${idx}].callButton.phoneNumber tidak valid`);
            hydratedBtn.callButton = {
                displayText: requireText(btn.callButton.displayText, `buttons[${idx}].callButton.displayText`),
                phoneNumber
            };
        }
        return hydratedBtn;
    });

    const hydratedTemplate = {
        hydratedContentText: content.body,
        hydratedFooterText: content.footer || '',
        hydratedButtons
    };

    if (content.title) hydratedTemplate.hydratedTitleText = content.title;

    if (content.headerImage && options) {
        const media = await ensureMedia('image', content.headerImage, options);
        hydratedTemplate.imageMessage = media.imageMessage;
    } else if (content.headerVideo && options) {
        const media = await ensureMedia('video', content.headerVideo, options);
        hydratedTemplate.videoMessage = media.videoMessage;
    } else if (content.headerDocument && options) {
        const media = await ensureMedia(
            'document',
            {
                ...(typeof content.headerDocument === 'object'
                    ? content.headerDocument
                    : { url: content.headerDocument }),
                fileName: content.headerDocument.filename || 'document.pdf'
            },
            options
        );
        hydratedTemplate.documentMessage = media.documentMessage;
    } else if (content.headerLocation) {
        const loc = content.headerLocation;
        hydratedTemplate.locationMessage = {
            degreesLatitude: loc.latitude,
            degreesLongitude: loc.longitude,
            name: loc.name,
            address: loc.address
        };
    }

    return { templateMessage: { hydratedTemplate } };
};

export const generateNativeFlowMessage = (body, buttons, options = {}) => {
    requireText(body, 'body');
    requireArray(buttons, 'buttons', { min: 1, max: 10 });

    const normalizedButtons = buttons.map((button, index) => {
        if (!button || typeof button.name !== 'string' || !button.name.trim()) {
            throw new TypeError(`buttons[${index}].name wajib diisi`);
        }
        let params = button.buttonParamsJson;
        if (typeof params === 'string') {
            try {
                params = JSON.parse(params);
            } catch {
                throw new TypeError(`buttons[${index}].buttonParamsJson bukan JSON valid`);
            }
        }
        if (!params || typeof params !== 'object' || Array.isArray(params)) {
            throw new TypeError(`buttons[${index}].buttonParamsJson harus berupa object/JSON object`);
        }
        return jsonButton(button.name.trim(), params);
    });

    return {
        interactiveMessage: {
            body: { text: body },
            ...(options.footer ? { footer: { text: requireText(options.footer, 'footer') } } : {}),
            ...(options.header
                ? {
                      header: {
                          title: options.header.title || '',
                          subtitle: options.header.subtitle || '',
                          hasMediaAttachment: !!options.header.hasMediaAttachment
                      }
                  }
                : {}),
            nativeFlowMessage: { buttons: normalizedButtons, messageParamsJson: '' }
        }
    };
};

export const generateNativeFlowWithHeaderMedia = async (body, buttons, headerMedia, options = {}) => {
    const base = generateNativeFlowMessage(body, buttons, options);
    if (options.headerImage && options.upload) {
        const media = await ensureMedia('image', options.headerImage, options);
        base.interactiveMessage.header = {
            title: options.header?.title || '',
            subtitle: options.header?.subtitle || '',
            hasMediaAttachment: true,
            imageMessage: media.imageMessage
        };
    } else if (options.headerVideo && options.upload) {
        const media = await ensureMedia('video', options.headerVideo, options);
        base.interactiveMessage.header = {
            title: options.header?.title || '',
            subtitle: options.header?.subtitle || '',
            hasMediaAttachment: true,
            videoMessage: media.videoMessage
        };
    } else if (options.headerDocument && options.upload) {
        const media = await ensureMedia(
            'document',
            {
                ...(typeof options.headerDocument === 'object'
                    ? options.headerDocument
                    : { url: options.headerDocument }),
                fileName: options.headerDocument.filename || 'document.pdf'
            },
            options
        );
        base.interactiveMessage.header = {
            title: options.header?.title || '',
            subtitle: options.header?.subtitle || '',
            hasMediaAttachment: true,
            documentMessage: media.documentMessage
        };
    } else if (headerMedia) {
        base.interactiveMessage.header = {
            ...(base.interactiveMessage.header || {}),
            hasMediaAttachment: true,
            ...(headerMedia.imageMessage ? { imageMessage: headerMedia.imageMessage } : {}),
            ...(headerMedia.videoMessage ? { videoMessage: headerMedia.videoMessage } : {}),
            ...(headerMedia.documentMessage ? { documentMessage: headerMedia.documentMessage } : {})
        };
    }
    return base;
};

export const generateCopyCodeButton = (body, copyCode, displayText = 'Copy Code', options = {}) => {
    return generateNativeFlowMessage(
        body,
        [
            jsonButton('cta_copy', {
                display_text: requireText(displayText, 'displayText'),
                copy_code: requireText(copyCode, 'copyCode')
            })
        ],
        options
    );
};

export const generateCallButton = (body, phoneNumber, displayText = 'Call', options = {}) => {
    const phone = requireText(phoneNumber, 'phoneNumber');
    if (!isValidPhone(phone)) throw new TypeError('phoneNumber harus berupa nomor telepon yang valid');
    return generateNativeFlowMessage(
        body,
        [
            jsonButton('cta_call', {
                display_text: requireText(displayText, 'displayText'),
                phone_number: phone
            })
        ],
        options
    );
};

export const generateUrlButtonMessage = (body, buttons, options = {}) => {
    const nativeButtons = requireArray(buttons, 'buttons').map((btn, index) => {
        if (!btn || typeof btn !== 'object') throw new TypeError(`buttons[${index}] tidak valid`);
        const url = requireText(btn.url, `buttons[${index}].url`);
        if (!isValidUrl(url)) throw new TypeError(`buttons[${index}].url harus URL http/https valid`);
        return jsonButton('cta_url', {
            display_text: requireText(btn.displayText, `buttons[${index}].displayText`),
            url,
            merchant_url: btn.merchantUrl || url
        });
    });
    return generateNativeFlowMessage(body, nativeButtons, {
        footer: options.footer,
        header: options.title ? { title: options.title } : options.header
    });
};

export const generateQuickReplyButtons = (body, buttons, options = {}) => {
    const nativeButtons = requireArray(buttons, 'buttons').map((btn, index) =>
        jsonButton('quick_reply', {
            display_text: requireText(btn?.displayText, `buttons[${index}].displayText`),
            id: requireText(btn?.id, `buttons[${index}].id`)
        })
    );
    return generateNativeFlowMessage(body, nativeButtons, {
        footer: options.footer,
        header: options.title ? { title: options.title } : options.header
    });
};

export const generateCombinedButtons = (body, buttons, options = {}) => {
    const nativeButtons = requireArray(buttons, 'buttons').map((btn, index) => {
        if (!btn || typeof btn !== 'object') throw new TypeError(`buttons[${index}] tidak valid`);
        const display_text = requireText(btn.displayText, `buttons[${index}].displayText`);
        switch (btn.type) {
            case 'url': {
                const url = requireText(btn.url, `buttons[${index}].url`);
                if (!isValidUrl(url)) throw new TypeError(`buttons[${index}].url harus URL http/https valid`);
                return jsonButton('cta_url', { display_text, url, merchant_url: btn.merchantUrl || url });
            }
            case 'reply':
                return jsonButton('quick_reply', { display_text, id: requireText(btn.id, `buttons[${index}].id`) });
            case 'copy':
                return jsonButton('cta_copy', { display_text, copy_code: requireText(btn.copyCode, `buttons[${index}].copyCode`) });
            case 'call': {
                const phoneNumber = requireText(btn.phoneNumber, `buttons[${index}].phoneNumber`);
                if (!isValidPhone(phoneNumber)) throw new TypeError(`buttons[${index}].phoneNumber tidak valid`);
                return jsonButton('cta_call', { display_text, phone_number: phoneNumber });
            }
            case 'reminder':
                return jsonButton('cta_reminder', { display_text });
            case 'cancel_reminder':
                return jsonButton('cta_cancel_reminder', { display_text });
            default:
                throw new TypeError(`buttons[${index}].type harus url, reply, copy, call, reminder, atau cancel_reminder`);
        }
    });
    return generateNativeFlowMessage(body, nativeButtons, {
        footer: options.footer,
        header: options.title ? { title: options.title } : options.header
    });
};

export const generateSingleSelectButton = (body, selectTitle, sections, options = {}) => {
    requireText(body, 'body');
    requireText(selectTitle, 'selectTitle');
    requireArray(sections, 'sections', { min: 1, max: 10 });

    const normalizedSections = sections.map((section, idx) => ({
        title: section.title || '',
        highlight_label: section.highlight_label || '',
        rows: requireArray(section.rows, `sections[${idx}].rows`, { min: 1, max: 10 }).map((row, rIdx) => ({
            header: row.header || '',
            title: requireText(row.title, `sections[${idx}].rows[${rIdx}].title`),
            description: row.description || '',
            id: requireText(row.id || row.rowId, `sections[${idx}].rows[${rIdx}].id`)
        }))
    }));

    return generateNativeFlowMessage(
        body,
        [
            jsonButton('single_select', {
                title: selectTitle,
                sections: normalizedSections
            })
        ],
        options
    );
};

export const generateMultiSelectButton = (body, selectTitle, sections, options = {}) => {
    requireText(body, 'body');
    requireText(selectTitle, 'selectTitle');
    requireArray(sections, 'sections', { min: 1, max: 10 });

    const normalizedSections = sections.map((section, idx) => ({
        title: section.title || '',
        highlight_label: section.highlight_label || '',
        rows: requireArray(section.rows, `sections[${idx}].rows`, { min: 1, max: 10 }).map((row, rIdx) => ({
            header: row.header || '',
            title: requireText(row.title, `sections[${idx}].rows[${rIdx}].title`),
            description: row.description || '',
            id: requireText(row.id || row.rowId, `sections[${idx}].rows[${rIdx}].id`)
        }))
    }));

    return generateNativeFlowMessage(
        body,
        [
            jsonButton('multi_select', {
                title: selectTitle,
                sections: normalizedSections
            })
        ],
        options
    );
};

export const generateAddressButton = (body, options = {}) => {
    return generateNativeFlowMessage(
        body,
        [
            jsonButton('address_message', {
                display_text: options.displayText || 'Kirim Alamat',
                ...(options.params || {})
            })
        ],
        options
    );
};

export const generateSendLocationButton = (body, options = {}) => {
    return generateNativeFlowMessage(
        body,
        [
            jsonButton('send_location', {
                display_text: options.displayText || 'Kirim Lokasi'
            })
        ],
        options
    );
};

export const generateCatalogButton = (body, businessPhone, options = {}) => {
    return generateNativeFlowMessage(
        body,
        [
            jsonButton('cta_catalog', {
                business_phone_number: requireText(businessPhone, 'businessPhone'),
                ...(options.params || {})
            })
        ],
        options
    );
};

export const generateMpmButton = (body, options = {}) => {
    return generateNativeFlowMessage(
        body,
        [
            jsonButton('mpm', {
                ...(options.params || {})
            })
        ],
        options
    );
};

export const generatePaymentInfoButton = (body, options = {}) => {
    return generateNativeFlowMessage(
        body,
        [
            jsonButton('payment_info', {
                ...(options.params || {})
            })
        ],
        options
    );
};

export const generatePaymentStatusButton = (body, options = {}) => {
    return generateNativeFlowMessage(
        body,
        [
            jsonButton('payment_status', {
                ...(options.params || {})
            })
        ],
        options
    );
};

export const generatePaymentMethodButton = (body, options = {}) => {
    return generateNativeFlowMessage(
        body,
        [
            jsonButton('payment_method', {
                ...(options.params || {})
            })
        ],
        options
    );
};

export const generatePaymentKeyInfoButton = (body, options = {}) => {
    return generateNativeFlowMessage(
        body,
        [
            jsonButton('payment_key_info', {
                ...(options.params || {})
            })
        ],
        options
    );
};

export const generateReviewOrderButton = (body, options = {}) => {
    return generateNativeFlowMessage(
        body,
        [
            jsonButton('review_order', {
                ...(options.params || {})
            })
        ],
        options
    );
};

export const generateReviewAndPayButton = (body, options = {}) => {
    return generateNativeFlowMessage(
        body,
        [
            jsonButton('review_and_pay', {
                ...(options.params || {})
            })
        ],
        options
    );
};

export const generateSendPaymentRequestButton = (body, options = {}) => {
    return generateNativeFlowMessage(
        body,
        [
            jsonButton('send_payment_request', {
                ...(options.params || {})
            })
        ],
        options
    );
};

export const generateWaPaymentTransactionDetailsButton = (body, options = {}) => {
    return generateNativeFlowMessage(
        body,
        [
            jsonButton('wa_payment_transaction_details', {
                ...(options.params || {})
            })
        ],
        options
    );
};

export const generateCallPermissionRequestButton = (body, options = {}) => {
    return generateNativeFlowMessage(
        body,
        [
            jsonButton('call_permission_request', {
                ...(options.params || {})
            })
        ],
        options
    );
};

export const generateAutomatedGreetingMessageViewCatalogButton = (body, options = {}) => {
    return generateNativeFlowMessage(
        body,
        [
            jsonButton('automated_greeting_message_view_catalog', {
                ...(options.params || {})
            })
        ],
        options
    );
};

export const generateFlowMessage = async (flowId, body, options = {}) => {
    requireText(flowId, 'flowId');
    requireText(body, 'body');

    const flowContent = {
        interactiveMessage: {
            body: { text: body },
            ...(options.footer ? { footer: { text: requireText(options.footer, 'footer') } } : {}),
            ...(options.header ? { header: { title: options.header.title || '', subtitle: options.header.subtitle || '', hasMediaAttachment: false } } : {}),
            nativeFlowMessage: {
                buttons: [
                    jsonButton('flow', {
                        flow_id: flowId,
                        flow_message_version: options.version || '3',
                        flow_cta: options.cta || 'Buka Formulir',
                        flow_action: options.action || 'navigate',
                        ...(options.actionPayload ? { flow_action_payload: options.actionPayload } : {}),
                        ...(options.token ? { flow_token: options.token } : {}),
                        mode: options.mode || 'published',
                        ...(options.params || {})
                    })
                ],
                messageParamsJson: ''
            }
        }
    };

    return flowContent;
};

export const generateFormFlowMessage = async (flowId, body, formFields, options = {}) => {
    requireText(flowId, 'flowId');
    requireText(body, 'body');
    requireArray(formFields, 'formFields', { min: 1, max: 50 });

    return generateFlowMessage(flowId, body, {
        ...options,
        action: 'navigate',
        actionPayload: {
            screen: options.screen || 'FORM',
            data: { formFields }
        }
    });
};

export const generateCombinedInteractive = async (body, buttons, options = {}) => {
    requireText(body, 'body');
    requireArray(buttons, 'buttons', { min: 1, max: 10 });

    const normalizedButtons = buttons.map((btn, index) => {
        if (!btn || typeof btn.name !== 'string') {
            throw new TypeError(`buttons[${index}].name wajib diisi`);
        }
        let params = btn.buttonParamsJson;
        if (typeof params === 'string') {
            try {
                params = JSON.parse(params);
            } catch {
                throw new TypeError(`buttons[${index}].buttonParamsJson bukan JSON valid`);
            }
        }
        if (!params || typeof params !== 'object') {
            throw new TypeError(`buttons[${index}].buttonParamsJson harus berupa object`);
        }
        return jsonButton(btn.name.trim(), params);
    });

    const base = {
        interactiveMessage: {
            body: { text: body },
            ...(options.footer ? { footer: { text: requireText(options.footer, 'footer') } } : {}),
            ...(options.header ? { header: { title: options.header.title || '', subtitle: options.header.subtitle || '', hasMediaAttachment: false } } : {}),
            nativeFlowMessage: { buttons: normalizedButtons, messageParamsJson: '' }
        }
    };

    if (options.headerImage && options.upload) {
        const media = await ensureMedia('image', options.headerImage, options);
        base.interactiveMessage.header = {
            title: options.header?.title || '',
            subtitle: options.header?.subtitle || '',
            hasMediaAttachment: true,
            imageMessage: media.imageMessage
        };
    } else if (options.headerVideo && options.upload) {
        const media = await ensureMedia('video', options.headerVideo, options);
        base.interactiveMessage.header = {
            title: options.header?.title || '',
            subtitle: options.header?.subtitle || '',
            hasMediaAttachment: true,
            videoMessage: media.videoMessage
        };
    } else if (options.headerDocument && options.upload) {
        const media = await ensureMedia(
            'document',
            {
                ...(typeof options.headerDocument === 'object'
                    ? options.headerDocument
                    : { url: options.headerDocument }),
                fileName: options.headerDocument.filename || 'document.pdf'
            },
            options
        );
        base.interactiveMessage.header = {
            title: options.header?.title || '',
            subtitle: options.header?.subtitle || '',
            hasMediaAttachment: true,
            documentMessage: media.documentMessage
        };
    }

    return base;
};

export default {
    generateInteractiveButtonMessage,
    generateInteractiveListMessage,
    generateTemplateMessage,
    generateNativeFlowMessage,
    generateNativeFlowWithHeaderMedia,
    generateCopyCodeButton,
    generateCallButton,
    generateUrlButtonMessage,
    generateQuickReplyButtons,
    generateCombinedButtons,
    generateSingleSelectButton,
    generateMultiSelectButton,
    generateAddressButton,
    generateSendLocationButton,
    generateCatalogButton,
    generateMpmButton,
    generatePaymentInfoButton,
    generatePaymentStatusButton,
    generatePaymentMethodButton,
    generatePaymentKeyInfoButton,
    generateReviewOrderButton,
    generateReviewAndPayButton,
    generateSendPaymentRequestButton,
    generateWaPaymentTransactionDetailsButton,
    generateCallPermissionRequestButton,
    generateAutomatedGreetingMessageViewCatalogButton,
    generateFlowMessage,
    generateFormFlowMessage,
    generateCombinedInteractive
};
