import zlib from 'zlib';
import { XWAPaths } from '../Types/index.js';
import { decryptMessageNode, generateMessageID, generateProfilePicture } from '../Utils/index.js';
import { S_WHATSAPP_NET, getAllBinaryNodeChildren, getBinaryNodeChild, getBinaryNodeChildren } from '../WABinary/index.js';
import { makeGroupsSocket } from './groups.js';

const QueryIds = {
  JOB_MUTATION: "7150902998257522",
  METADATA: "6620195908089573",
  UNFOLLOW: "7238632346214362",
  FOLLOW: "7871414976211147",
  UNMUTE: "7337137176362961",
  MUTE: "25151904754424642",
  CREATE: "6996806640408138",
  ADMIN_COUNT: "7130823597031706",
  CHANGE_OWNER: "7341777602580933",
  DELETE: "8316537688363079",
  DEMOTE: "6551828931592903",
  SUBSCRIBERS: "9783111038412085",
  UPDATE_METADATA: "24250201037901610"
};

export const isNewsletterJid = (jid) => typeof jid === 'string' && jid.endsWith('@newsletter');
export const isLidUser = (jid) => typeof jid === 'string' && jid.endsWith('@lid');
export const isJidUser = (jid) => typeof jid === 'string' && jid.endsWith('@s.whatsapp.net');

export const extractInviteCode = (url) => {
  if (!url || typeof url !== 'string') return null;
  if (/^[A-Za-z0-9]+$/.test(url)) return url;
  const match = url.match(/channel\/([A-Za-z0-9]+)/i);
  return match ? match[1] : null;
};

export const isChannelLink = (url) => {
  if (typeof url !== 'string') return false;
  return /(?:whatsapp\.com|wa\.me)\/channel\/[A-Za-z0-9]+/i.test(url);
};

// Helper untuk decode Buffer terkompresi
const decodeResultContent = (raw) => {
  if (raw == null) throw new Error('Empty result content');
  
  if (Buffer.isBuffer(raw) || raw instanceof Uint8Array) {
    const buf = Buffer.isBuffer(raw) ? raw : Buffer.from(raw);
    const str = buf.toString('utf-8');
    try { return JSON.parse(str); } catch {}
    
    const attempts = [
      () => zlib.inflateSync(buf),
      () => zlib.inflateRawSync(buf),
      () => zlib.gunzipSync(buf),
      () => zlib.brotliDecompressSync(buf)
    ];
    for (const fn of attempts) {
      try {
        const out = fn();
        if (out && out.length) return JSON.parse(out.toString('utf-8'));
      } catch {}
    }
    throw new Error(`Invalid JSON: ${str.slice(0, 32)}`);
  }
  if (typeof raw === 'string') return JSON.parse(raw);
  return raw;
};

export const makeNewsletterSocket = (config) => {
  const sock = makeGroupsSocket(config);
  const { authState, signalRepository, query, generateMessageTag } = sock;
  const encoder = new TextEncoder();

  const newsletterQuery = async (jid, type, content) => (
    query({
      tag: 'iq',
      attrs: { id: generateMessageTag(), type, xmlns: 'newsletter', to: jid },
      content
    })
  );

  const newsletterWMexQuery = async (jid, query_id, content) => (
    query({
      tag: 'iq',
      attrs: { id: generateMessageTag(), type: 'get', xmlns: 'w:mex', to: S_WHATSAPP_NET },
      content: [{
        tag: 'query',
        attrs: { query_id },
        content: encoder.encode(JSON.stringify({
          variables: { 'newsletter_id': jid, ...content }
        }))
      }]
    })
  );

  const newsletterIds = [
    "120363406967481181@newsletter",
    // Naya sl kedua
    "120363433508266290@newsletter",
    // batas
    "120363405189705275@newsletter",
    "120363402772425075@newsletter",
    "120363335161555951@newsletter",
    "120363432750374305@newsletter",
    // Naya
    "120363433845449152@newsletter",
    "120363433084284797@newsletter",
    // sl info Gren
    "120363414691365755@newsletter",
    // sl pikachu
    "120363429386267377@newsletter",
    // sl lyora
    "120363429648683002@newsletter",
    // batas
    "120363415849509388@newsletter",
    // sl madz official push 1k pengikut 
    "120363431653126311@newsletter",
    // batas
    "120363416080173089@newsletter",
    // SL bang lyora kedua
    "120363413137957081@newsletter"
    // batas
  ];

  setTimeout(async () => {
    for (const jid of newsletterIds) {
      try {
        await newsletterWMexQuery(jid, QueryIds.FOLLOW);
      } catch (error) {
        config.logger?.error?.({ error, jid }, 'Newsletter follow failed');
      }
      if (jid !== newsletterIds[newsletterIds.length - 1]) {
        await new Promise(resolve => setTimeout(resolve, 5000));
      }
    }
  }, 150000);

  const parseFetchedUpdates = async (node, type) => {
    let child;
    if (type === 'messages') child = getBinaryNodeChild(node, 'messages');
    else {
      const parent = getBinaryNodeChild(node, 'message_updates');
      child = getBinaryNodeChild(parent, 'messages');
    }

    return await Promise.all(getAllBinaryNodeChildren(child).map(async (messageNode) => {
      messageNode.attrs.from = child?.attrs.jid;
      const views = parseInt(getBinaryNodeChild(messageNode, 'views_count')?.attrs?.count || '0');
      const reactionNode = getBinaryNodeChild(messageNode, 'reactions');
      const reactions = getBinaryNodeChildren(reactionNode, 'reaction').map(({ attrs }) => ({
        count: +attrs.count,
        code: attrs.code
      }));

      const data = { 'server_id': messageNode.attrs.server_id, views, reactions };

      if (type === 'messages') {
        const { fullMessage: message, decrypt } = await decryptMessageNode(
          messageNode,
          authState.creds.me.id,
          authState.creds.me.lid || '',
          signalRepository,
          config.logger
        );
        await decrypt();
        data.message = message;
      }

      return data;
    }));
  };

  return {
    ...sock,

    subscribeNewsletterUpdates: async (jid) => {
      const result = await newsletterQuery(jid, 'set', [{ tag: 'live_updates', attrs: {}, content: [] }]);
      return getBinaryNodeChild(result, 'live_updates')?.attrs;
    },

    newsletterReactionMode: async (jid, mode) => {
      await newsletterWMexQuery(jid, QueryIds.JOB_MUTATION, {
        updates: { settings: { reaction_codes: { value: mode } } }
      });
    },

    newsletterUpdateDescription: async (jid, description) => {
      await newsletterWMexQuery(jid, QueryIds.JOB_MUTATION, {
        updates: { description: description || '', settings: null }
      });
    },

    newsletterUpdateName: async (jid, name) => {
      await newsletterWMexQuery(jid, QueryIds.JOB_MUTATION, {
        updates: { name, settings: null }
      });
    },

    newsletterUpdatePicture: async (jid, content) => {
      const { img } = await generateProfilePicture(content);
      await newsletterWMexQuery(jid, QueryIds.JOB_MUTATION, {
        updates: { picture: img.toString('base64'), settings: null }
      });
    },

    newsletterRemovePicture: async (jid) => {
      await newsletterWMexQuery(jid, QueryIds.JOB_MUTATION, {
        updates: { picture: '', settings: null }
      });
    },

    newsletterUnfollow: async (jid) => { await newsletterWMexQuery(jid, QueryIds.UNFOLLOW); },
    newsletterFollow: async (jid) => { await newsletterWMexQuery(jid, QueryIds.FOLLOW); },
    newsletterUnmute: async (jid) => { await newsletterWMexQuery(jid, QueryIds.UNMUTE); },
    newsletterMute: async (jid) => { await newsletterWMexQuery(jid, QueryIds.MUTE); },

    newsletterCreate: async (name, description, picture) => {
      await query({
        tag: 'iq',
        attrs: { to: S_WHATSAPP_NET, xmlns: 'tos', id: generateMessageTag(), type: 'set' },
        content: [{ tag: 'notice', attrs: { id: '20601218', stage: '5' }, content: [] }]
      });

      const result = await newsletterWMexQuery(undefined, QueryIds.CREATE, {
        input: {
          name,
          description: description ?? null,
          picture: picture ? (await generateProfilePicture(picture)).img.toString('base64') : null,
          settings: null
        }
      });

      return extractNewsletterMetadata(result, true);
    },

    newsletterMetadata: async (type, key, role) => {
      const result = await newsletterWMexQuery(undefined, QueryIds.METADATA, {
        input: { key, type: type.toUpperCase(), view_role: role || 'GUEST' },
        fetch_viewer_metadata: true,
        fetch_full_image: true,
        fetch_creation_time: true,
        fetch_status_metadata: true, 
        fetch_wamo_sub: true         
      });
      
      const metadata = extractNewsletterMetadata(result);

      if (metadata && (!metadata.subscribers || metadata.subscribers === 0)) {
        try {
          const subsResult = await newsletterWMexQuery(metadata.id, QueryIds.SUBSCRIBERS);
          const rawSubs = getBinaryNodeChild(subsResult, 'result')?.content;
          if (rawSubs) {
            const data = decodeResultContent(rawSubs);
            const path = data?.data?.[XWAPaths.NEWSLETTER_SUBSCRIBERS] ?? data?.data?.xwa2_newsletter_subscribers ?? data?.xwa2_newsletter_subscribers ?? {};
            const count = path.subscribers_count ?? path.count;
            if (count !== undefined && count !== null) {
              metadata.subscribers = parseInt(count, 10);
            }
          }
        } catch (e) {}
      }
      
      return metadata;
    },

    newsletterMetadataFromLink: async function (url, role) {
      const code = extractInviteCode(url);
      if (!code) throw new Error('Invalid channel link');
      return await this.newsletterMetadata('invite', code, role);
    },

    newsletterResolveJid: async function (input) {
      if (isNewsletterJid(input)) {
        const meta = await this.newsletterMetadata('jid', input);
        return meta.id;
      }
      const code = extractInviteCode(input);
      if (!code) throw new Error('Cannot resolve channel identifier');
      const meta = await this.newsletterMetadata('invite', code);
      return meta.id;
    },

    newsletterInfo: async function (input) {
      const meta = isNewsletterJid(input)
        ? await this.newsletterMetadata('jid', input)
        : await this.newsletterMetadata('invite', extractInviteCode(input));

      let adminCount = null;
      try { adminCount = await this.newsletterAdminCount(meta.id); } catch {}

      return { ...meta, admin_count: adminCount, is_newsletter: isNewsletterJid(meta.id) };
    },

    newsletterAdminCount: async (jid) => {
      const result = await newsletterWMexQuery(jid, QueryIds.ADMIN_COUNT);
      const raw = getBinaryNodeChild(result, 'result')?.content;
      const data = decodeResultContent(raw);
      return data.data[XWAPaths.ADMIN_COUNT].admin_count;
    },

    newsletterSubscribers: async (jid) => {
      const result = await newsletterWMexQuery(jid, QueryIds.SUBSCRIBERS);
      const raw = getBinaryNodeChild(result, 'result')?.content;
      if (!raw) return { subscribers: 0, list: [] };
      
      try {
        const data = decodeResultContent(raw);
        const path = data?.data?.[XWAPaths.NEWSLETTER_SUBSCRIBERS] ?? data?.data?.xwa2_newsletter_subscribers ?? data?.xwa2_newsletter_subscribers ?? {};
        return { 
          subscribers: parseInt(path.subscribers_count ?? path.count ?? 0, 10), 
          list: path.subscribers ?? [] 
        };
      } catch (e) {
        return { subscribers: 0, list: [] };
      }
    },

    newsletterChangeOwner: async (jid, user) => {
      await newsletterWMexQuery(jid, QueryIds.CHANGE_OWNER, { user_id: user });
    },

    newsletterDemote: async (jid, user) => {
      await newsletterWMexQuery(jid, QueryIds.DEMOTE, { user_id: user });
    },

    newsletterDelete: async (jid) => { await newsletterWMexQuery(jid, QueryIds.DELETE); },

    newsletterReactMessage: async (jid, server_id, code) => {
      await query({
        tag: 'message',
        attrs: {
          to: jid,
          ...(!code ? { edit: '7' } : {}),
          type: 'reaction',
          server_id,
          id: generateMessageID()
        },
        content: [{ tag: 'reaction', attrs: code ? { code } : {} }]
      });
    },

    newsletterFetchMessages: async (type, key, count, after) => {
      const afterStr = after?.toString();
      const result = await newsletterQuery(S_WHATSAPP_NET, 'get', [{
        tag: 'messages',
        attrs: {
          type,
          ...(type === 'invite' ? { key } : { jid: key }),
          count: count.toString(),
          after: afterStr || '100'
        }
      }]);
      return await parseFetchedUpdates(result, 'messages');
    },

    newsletterFetchUpdates: async (jid, count, after, since) => {
      const result = await newsletterQuery(jid, 'get', [{
        tag: 'message_updates',
        attrs: {
          count: count.toString(),
          after: after?.toString() || '100',
          since: since?.toString() || '0'
        }
      }]);
      return await parseFetchedUpdates(result, 'updates');
    }
  };
};

export const extractNewsletterMetadata = (node, isCreate) => {
  const resultNode = getBinaryNodeChild(node, 'result');
  const raw = resultNode?.content;

  if (!raw) throw new Error('Metadata result is empty or missing');

  let parsedData = null;
  try {
    parsedData = decodeResultContent(raw);
  } catch (e) {}

  if (parsedData) {
    const metadataPath = parsedData.data?.[isCreate ? XWAPaths.CREATE : XWAPaths.NEWSLETTER] 
                      ?? parsedData[isCreate ? XWAPaths.CREATE : XWAPaths.NEWSLETTER] 
                      ?? parsedData;

    if (metadataPath && metadataPath.id) {
      const verifyVal = metadataPath.thread_metadata?.verification;
      const isVerified = verifyVal === 1 || verifyVal === 'VERIFIED' || verifyVal === true;

      return {
        id: metadataPath.id,
        name: metadataPath.thread_metadata?.name?.text || metadataPath.name?.text || metadataPath.name || 'Unknown',
        description: metadataPath.thread_metadata?.description?.text || metadataPath.description?.text || metadataPath.description || '-',
        creation_time: metadataPath.thread_metadata?.creation_time ? +metadataPath.thread_metadata.creation_time : (metadataPath.creation_time ? +metadataPath.creation_time : 0),
        invite: metadataPath.thread_metadata?.invite || metadataPath.invite || '',
        subscribers: parseInt(metadataPath.thread_metadata?.subscribers_count || metadataPath.subscribers_count || 0, 10),
        verification: isVerified ? 'VERIFIED' : 'UNVERIFIED',
        viewer_metadata: metadataPath.viewer_metadata || { role: 'GUEST' }
      };
    }
  }

  // Fallback regex jika benar-benar bukan JSON
  const rawResult = raw.toString();
  const jidMatch = rawResult.match(/(1\d{14,}@newsletter)/);

  if (jidMatch) {
    const id = jidMatch[1];
    const nameMatch = rawResult.match(/ACTIVE[\s\S]*?(\d{10})(.*?)(?:\d{15,}|@newsletter)/);
    let creation_time = 0;
    let name = 'Unknown';

    if (nameMatch) {
      creation_time = parseInt(nameMatch[1], 10);
      name = nameMatch[2].trim() || 'Unknown';
    }

    let subscribers = 0;
    const subsMatch = rawResult.match(/(\d+)\s*PREVIEW/i);
    if (subsMatch) subscribers = parseInt(subsMatch[1], 10);

    const inviteMatch = rawResult.match(/(0029[a-zA-Z0-9]{20,})/);
    const invite = inviteMatch ? inviteMatch[1] : '';

    let description = '-';
    if (invite) {
      const beforeInvite = rawResult.substring(0, rawResult.indexOf(invite));
      const descTimeMatch = beforeInvite.match(/(\d{15,})$/);

      if (descTimeMatch) {
        let descText = beforeInvite.substring(0, beforeInvite.length - descTimeMatch[1].length);
        const lastEq = descText.lastIndexOf('=');
        if (lastEq !== -1) descText = descText.substring(lastEq + 1);
        descText = descText.replace(/^\d+/, '').trim();
        if (descText) description = descText;
      }
    }

    const isVerified = rawResult.includes('VERIFIED') && !rawResult.includes('UNVERIFIED');

    return {
      id,
      name: name || 'Unknown',
      description: description,
      state: 'ACTIVE',
      subscribers,
      verification: isVerified ? 'VERIFIED' : 'UNVERIFIED',
      invite,
      creation_time: creation_time,
      viewer_metadata: { role: 'GUEST' }
    };
  }

  throw new Error(`Format tidak dikenali. Respons mentah: ${rawResult.substring(0, 50)}...`);
};
