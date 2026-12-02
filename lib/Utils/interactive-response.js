const WRAPPER_KEYS = [
    'ephemeralMessage',
    'viewOnceMessage',
    'viewOnceMessageV2',
    'viewOnceMessageV2Extension',
    'documentWithCaptionMessage',
    'editedMessage',
    'deviceSentMessage'
];

const unwrapMessage = (message) => {
    let current = message;
    for (let i = 0; i < 10 && current && typeof current === 'object'; i++) {
        const wrapper = WRAPPER_KEYS.find((key) => current[key]?.message);
        if (!wrapper) break;
        current = current[wrapper].message;
    }
    return current && typeof current === 'object' ? current : {};
};

const parseParams = (paramsJson) => {
    if (typeof paramsJson !== 'string' || !paramsJson.trim()) return null;
    try {
        const value = JSON.parse(paramsJson);
        return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
    } catch {
        return null;
    }
};

const parseSections = (sections) => {
    if (!Array.isArray(sections)) return [];
    return sections.map((section) => ({
        title: section?.title ?? null,
        highlightLabel: section?.highlight_label ?? section?.highlightLabel ?? null,
        rows: Array.isArray(section?.rows)
            ? section.rows.map((row) => ({
                  header: row?.header ?? null,
                  title: row?.title ?? null,
                  description: row?.description ?? null,
                  id: row?.id ?? row?.row_id ?? row?.rowId ?? null
              }))
            : []
    }));
};

export function extractInteractiveResponse(message) {
    const content = unwrapMessage(message?.message ?? message);

    const response = content.interactiveResponseMessage?.nativeFlowResponseMessage;
    if (response) {
        const params = parseParams(response.paramsJson);
        const type = response.name || params?.name || 'native_flow';

        const base = {
            type: 'native_flow',
            name: response.name ?? null,
            id: params?.id ?? params?.selected_id ?? params?.row_id ?? params?.rowId ?? null,
            params,
            raw: response
        };

        switch (type) {
            case 'single_select':
            case 'multi_select':
                return {
                    ...base,
                    selectType: type,
                    title: params?.title ?? null,
                    sections: parseSections(params?.sections),
                    selectedIds: Array.isArray(params?.selected_ids)
                        ? params.selected_ids
                        : params?.selected_id
                          ? [params.selected_id]
                          : []
                };
            case 'address_message':
                return {
                    ...base,
                    address: {
                        name: params?.name ?? null,
                        phone: params?.phone ?? params?.phone_number ?? null,
                        address: params?.address ?? params?.address_line ?? null,
                        city: params?.city ?? null,
                        state: params?.state ?? null,
                        country: params?.country ?? params?.country_code ?? null,
                        postalCode: params?.postal_code ?? params?.postalCode ?? null,
                        type: params?.type ?? null
                    }
                };
            case 'send_location':
                return {
                    ...base,
                    location: {
                        latitude: params?.latitude ?? params?.degrees_latitude ?? null,
                        longitude: params?.longitude ?? params?.degrees_longitude ?? null,
                        name: params?.name ?? null,
                        address: params?.address ?? null,
                        url: params?.url ?? null
                    }
                };
            case 'cta_catalog':
            case 'mpm':
            case 'catalog_message':
                return {
                    ...base,
                    catalog: {
                        businessPhone: params?.business_phone_number ?? params?.businessPhone ?? null,
                        productId: params?.product_id ?? params?.productId ?? null,
                        catalogType: params?.catalog_type ?? params?.catalogType ?? null
                    }
                };
            case 'cta_call':
                return {
                    ...base,
                    phone: params?.phone_number ?? params?.phone ?? null,
                    displayText: params?.display_text ?? params?.displayText ?? null
                };
            case 'cta_copy':
                return {
                    ...base,
                    copyCode: params?.copy_code ?? params?.copyCode ?? null,
                    displayText: params?.display_text ?? params?.displayText ?? null
                };
            case 'cta_url':
                return {
                    ...base,
                    url: params?.url ?? params?.merchant_url ?? null,
                    displayText: params?.display_text ?? params?.displayText ?? null
                };
            case 'quick_reply':
                return {
                    ...base,
                    displayText: params?.display_text ?? params?.displayText ?? null
                };
            case 'review_and_pay':
            case 'review_order':
            case 'payment_info':
            case 'payment_key_info':
            case 'payment_status':
            case 'payment_method':
            case 'send_payment_request':
            case 'wa_payment_transaction_details':
                return {
                    ...base,
                    payment: {
                        amount: params?.amount ?? params?.amount_1000 ?? params?.amount1000 ?? null,
                        currency: params?.currency ?? params?.currency_code ?? null,
                        orderId: params?.order_id ?? params?.orderId ?? null,
                        referenceId: params?.reference_id ?? params?.referenceId ?? null,
                        status: params?.status ?? null,
                        method: params?.method ?? null,
                        transactionId: params?.transaction_id ?? params?.transactionId ?? null
                    }
                };
            case 'call_permission_request':
                return {
                    ...base,
                    callPermission: {
                        phone: params?.phone_number ?? params?.phone ?? null,
                        granted: params?.granted === true
                    }
                };
            case 'automated_greeting_message_view_catalog':
                return {
                    ...base,
                    greetingCatalog: {
                        businessPhone: params?.business_phone_number ?? null,
                        messageId: params?.message_id ?? params?.messageId ?? null
                    }
                };
            case 'flow':
                return {
                    ...base,
                    flow: {
                        flowId: params?.flow_id ?? params?.flowId ?? null,
                        flowToken: params?.flow_token ?? params?.flowToken ?? null,
                        flowAction: params?.flow_action ?? params?.flowAction ?? null,
                        flowActionPayload: params?.flow_action_payload ?? params?.flowActionPayload ?? null,
                        screen: params?.screen ?? null,
                        data: params?.data ?? null,
                        response: params?.response ?? params?.form_response ?? null
                    }
                };
            case 'cta_reminder':
            case 'cta_cancel_reminder':
                return {
                    ...base,
                    displayText: params?.display_text ?? params?.displayText ?? null
                };
            default:
                return base;
        }
    }

    const button = content.buttonsResponseMessage;
    if (button) {
        return {
            type: 'button',
            id: button.selectedButtonId ?? null,
            displayText: button.selectedDisplayText ?? null,
            raw: button
        };
    }

    const list = content.listResponseMessage?.singleSelectReply;
    if (list) {
        return {
            type: 'list',
            id: list.selectedRowId ?? null,
            title: content.listResponseMessage?.title ?? null,
            description: content.listResponseMessage?.description ?? null,
            raw: list,
            rawMessage: content.listResponseMessage
        };
    }

    const template = content.templateButtonReplyMessage;
    if (template) {
        return {
            type: 'template',
            id: template.selectedId ?? null,
            displayText: template.selectedDisplayText ?? null,
            raw: template
        };
    }

    const listResponse = content.listResponseMessage;
    if (listResponse) {
        return {
            type: 'list',
            id: listResponse.singleSelectReply?.selectedRowId ?? null,
            title: listResponse.title ?? null,
            description: listResponse.description ?? null,
            raw: listResponse.singleSelectReply ?? listResponse,
            rawMessage: listResponse
        };
    }

    const interactive = content.interactiveResponseMessage;
    if (interactive && !interactive.nativeFlowResponseMessage) {
        return {
            type: 'interactive_unknown',
            id: null,
            raw: interactive
        };
    }

    return null;
}

export function attachInteractiveResponseHandler(sock, handler, options = {}) {
    if (!sock?.ev || typeof sock.ev.on !== 'function') throw new TypeError('sock.ev.on wajib tersedia');
    if (typeof handler !== 'function') throw new TypeError('handler wajib berupa function');

    let attached = true;
    const onUpsert = (update) => {
        if (!attached || !update || !Array.isArray(update.messages)) return;
        for (const message of update.messages) {
            const response = extractInteractiveResponse(message);
            if (!response) continue;
            if (!response.id && !options.includeUnidentified) continue;
            try {
                const result = handler(response, message, update);
                if (result && typeof result.then === 'function') {
                    result.catch((error) => options.onError?.(error, message));
                }
            } catch (error) {
                options.onError?.(error, message);
            }
        }
    };

    sock.ev.on('messages.upsert', onUpsert);
    return () => {
        if (!attached) return;
        attached = false;
        if (typeof sock.ev.off === 'function') sock.ev.off('messages.upsert', onUpsert);
        else if (typeof sock.ev.removeListener === 'function') sock.ev.removeListener('messages.upsert', onUpsert);
    };
}

export function isInteractiveResponse(message) {
    return extractInteractiveResponse(message) !== null;
}

export function getInteractiveResponseType(message) {
    const response = extractInteractiveResponse(message);
    return response ? response.type : null;
}

export function getInteractiveResponseId(message) {
    const response = extractInteractiveResponse(message);
    return response ? response.id : null;
}

export default {
    extractInteractiveResponse,
    attachInteractiveResponseHandler,
    isInteractiveResponse,
    getInteractiveResponseType,
    getInteractiveResponseId
};
