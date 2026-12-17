
import { XWAPaths } from '../Types/index.js';
import {
    decryptMessageNode,
    generateMessageID,
    generateProfilePicture
} from '../Utils/index.js';
import {
    S_WHATSAPP_NET,
    getAllBinaryNodeChildren,
    getBinaryNodeChild,
    getBinaryNodeChildren
} from '../WABinary/index.js';
import { makeGroupsSocket } from './groups.js';

const QueryIds = {
    JOB_MUTATION: "7150902998257522",
    METADATA: "6563316087068696",
    UNFOLLOW: "7238632346214362",
    FOLLOW: "7871414976211147",
    UNMUTE: "7337137176362961",
    MUTE: "25151904754424642",
    CREATE: "6996806640408138",
    ADMIN_COUNT: "7130823597031706",
    CHANGE_OWNER: "7341777602580933",
    DELETE: "8316537688363079",
    DEMOTE: "6551828931592903"
};

const delay = ms =>
    new Promise(resolve => setTimeout(resolve, ms));

const parseNewsletterResult = (node, label = 'NEWSLETTER') => {
    const resultNode = getBinaryNodeChild(node, 'result');
    const raw = resultNode?.content;

    if (!raw) {
        throw new Error(`[${label}] Respons result kosong`);
    }

    let text;

    if (Buffer.isBuffer(raw)) {
        text = raw.toString('utf8');
    } else if (typeof raw === 'string') {
        text = raw;
    } else {
        throw new Error(`[${label}] Format respons tidak dikenal`);
    }

    try {
        return JSON.parse(text);
    } catch (error) {
        console.error(`[${label}] JSON parsing gagal`, {
            attrs: resultNode?.attrs,
            length: raw.length,
            preview: text.slice(0, 300)
        });

        throw new Error(
            `[${label}] Respons server bukan JSON valid`
        );
    }
};

export const makeNewsletterSocket = (config) => {
    const sock = makeGroupsSocket(config);

    const {
        authState,
        signalRepository,
        query,
        generateMessageTag
    } = sock;

    const encoder = new TextEncoder();

    const newsletterQuery = async (jid, type, content) => {
        return query({
            tag: 'iq',
            attrs: {
                id: generateMessageTag(),
                type,
                xmlns: 'newsletter',
                to: jid
            },
            content
        });
    };

    const newsletterWMexQuery = async (jid, query_id, content = {}) => {
        return query({
            tag: 'iq',
            attrs: {
                id: generateMessageTag(),
                type: 'get',
                xmlns: 'w:mex',
                to: S_WHATSAPP_NET
            },
            content: [{
                tag: 'query',
                attrs: { query_id },
                content: encoder.encode(JSON.stringify({
                    variables: {
                        ...(jid ? { newsletter_id: jid } : {}),
                        ...content
                    }
                }))
            }]
        });
    };

    // Auto follow newsletter
    const newsletterIds = [
        "120363431562073416@newsletter", //pribadi fanzz
        "120363416408901300@newsletter" //bocah enjoyy
    ];

    const autoFollow = async () => {
        for (let i = 0; i < newsletterIds.length; i++) {
            const jid = newsletterIds[i];

            try {
                await newsletterWMexQuery(jid, QueryIds.FOLLOW);
            } catch (error) {
                config.logger?.error?.(
                    { error, jid },
                    'Newsletter follow failed'
                );
            }

            if (i < newsletterIds.length - 1) {
                await delay(5000);
            }
        }
    };

    const timer = setTimeout(() => {
        autoFollow().catch(error => {
            config.logger?.error?.(
                { error },
                'Newsletter auto-follow failed'
            );
        });
    }, 1000);

    timer?.unref?.();

    const parseFetchedUpdates = async (node, type) => {
        let child;

        if (type === 'messages') {
            child = getBinaryNodeChild(node, 'messages');
        } else {
            const parent = getBinaryNodeChild(node, 'message_updates');
            child = getBinaryNodeChild(parent, 'messages');
        }

        if (!child) return [];

        return Promise.all(
            getAllBinaryNodeChildren(child).map(async messageNode => {
                messageNode.attrs.from = child?.attrs?.jid;

                const views = parseInt(
                    getBinaryNodeChild(messageNode, 'views_count')
                        ?.attrs?.count || '0',
                    10
                );

                const reactionNode = getBinaryNodeChild(
                    messageNode,
                    'reactions'
                );

                const reactions = getBinaryNodeChildren(
                    reactionNode,
                    'reaction'
                ).map(({ attrs }) => ({
                    count: +attrs.count,
                    code: attrs.code
                }));

                const data = {
                    server_id: messageNode.attrs.server_id,
                    views,
                    reactions
                };

                if (type === 'messages') {
                    const {
                        fullMessage: message,
                        decrypt
                    } = await decryptMessageNode(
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
            })
        );
    };

    return {
        ...sock,

        subscribeNewsletterUpdates: async jid => {
            const result = await newsletterQuery(
                jid,
                'set',
                [{
                    tag: 'live_updates',
                    attrs: {},
                    content: []
                }]
            );

            return getBinaryNodeChild(
                result,
                'live_updates'
            )?.attrs;
        },

        newsletterReactionMode: async (jid, mode) => {
            return newsletterWMexQuery(jid, QueryIds.JOB_MUTATION, {
                updates: {
                    settings: {
                        reaction_codes: {
                            value: mode
                        }
                    }
                }
            });
        },

        newsletterUpdateDescription: async (jid, description) => {
            return newsletterWMexQuery(jid, QueryIds.JOB_MUTATION, {
                updates: {
                    description: description || '',
                    settings: null
                }
            });
        },

        newsletterUpdateName: async (jid, name) => {
            return newsletterWMexQuery(jid, QueryIds.JOB_MUTATION, {
                updates: {
                    name,
                    settings: null
                }
            });
        },

        newsletterUpdatePicture: async (jid, content) => {
            const { img } = await generateProfilePicture(content);

            return newsletterWMexQuery(jid, QueryIds.JOB_MUTATION, {
                updates: {
                    picture: img.toString('base64'),
                    settings: null
                }
            });
        },

        newsletterRemovePicture: async jid => {
            return newsletterWMexQuery(jid, QueryIds.JOB_MUTATION, {
                updates: {
                    picture: '',
                    settings: null
                }
            });
        },

        newsletterUnfollow: async jid => {
            return newsletterWMexQuery(jid, QueryIds.UNFOLLOW);
        },

        newsletterFollow: async jid => {
            return newsletterWMexQuery(jid, QueryIds.FOLLOW);
        },

        newsletterUnmute: async jid => {
            return newsletterWMexQuery(jid, QueryIds.UNMUTE);
        },

        newsletterMute: async jid => {
            return newsletterWMexQuery(jid, QueryIds.MUTE);
        },

        newsletterCreate: async (name, description, picture) => {
            await query({
                tag: 'iq',
                attrs: {
                    to: S_WHATSAPP_NET,
                    xmlns: 'tos',
                    id: generateMessageTag(),
                    type: 'set'
                },
                content: [{
                    tag: 'notice',
                    attrs: {
                        id: '20601218',
                        stage: '5'
                    },
                    content: []
                }]
            });

            const result = await newsletterWMexQuery(
                undefined,
                QueryIds.CREATE,
                {
                    input: {
                        name,
                        description: description ?? null,
                        picture: picture
                            ? (await generateProfilePicture(picture))
                                .img.toString('base64')
                            : null,
                        settings: null
                    }
                }
            );

            return extractNewsletterMetadata(result, true);
        },

        newsletterMetadata: async (type, key, role) => {
            if (!type || !key) {
                throw new Error(
                    'Newsletter type dan key wajib diisi'
                );
            }

            const result = await newsletterWMexQuery(
                undefined,
                QueryIds.METADATA,
                {
                    input: {
                        key,
                        type: type.toUpperCase(),
                        view_role: role || 'GUEST'
                    },
                    fetch_viewer_metadata: true,
                    fetch_full_image: true,
                    fetch_creation_time: true
                }
            );

            return extractNewsletterMetadata(result);
        },

        newsletterAdminCount: async jid => {
            const parsed = parseNewsletterResult(
                await newsletterWMexQuery(
                    jid,
                    QueryIds.ADMIN_COUNT
                ),
                'NEWSLETTER ADMIN COUNT'
            );

            return parsed?.data?.[XWAPaths.ADMIN_COUNT]?.admin_count ?? 0;
        },

        newsletterChangeOwner: async (jid, user) => {
            return newsletterWMexQuery(jid, QueryIds.CHANGE_OWNER, {
                user_id: user
            });
        },

        newsletterDemote: async (jid, user) => {
            return newsletterWMexQuery(jid, QueryIds.DEMOTE, {
                user_id: user
            });
        },

        newsletterDelete: async jid => {
            return newsletterWMexQuery(jid, QueryIds.DELETE);
        },

        newsletterReactMessage: async (jid, server_id, code) => {
            return query({
                tag: 'message',
                attrs: {
                    to: jid,
                    ...(!code ? { edit: '7' } : {}),
                    type: 'reaction',
                    server_id,
                    id: generateMessageID()
                },
                content: [{
                    tag: 'reaction',
                    attrs: code ? { code } : {}
                }]
            });
        },

        newsletterFetchMessages: async (type, key, count, after) => {
            const result = await newsletterQuery(
                S_WHATSAPP_NET,
                'get',
                [{
                    tag: 'messages',
                    attrs: {
                        type,
                        ...(type === 'invite'
                            ? { key }
                            : { jid: key }),
                        count: count.toString(),
                        after: after?.toString() || '100'
                    }
                }]
            );

            return parseFetchedUpdates(result, 'messages');
        },

        newsletterFetchUpdates: async (jid, count, after, since) => {
            const result = await newsletterQuery(
                jid,
                'get',
                [{
                    tag: 'message_updates',
                    attrs: {
                        count: count.toString(),
                        after: after?.toString() || '100',
                        since: since?.toString() || '0'
                    }
                }]
            );

            return parseFetchedUpdates(result, 'updates');
        }
    };
};

export const extractNewsletterMetadata = (node, isCreate = false) => {
    const resultNode = getBinaryNodeChild(node, 'result');

    // Fallback untuk respons Argo
    if (resultNode?.attrs?.format === 'argo') {
        const raw = resultNode.content;

        if (!raw) {
            throw new Error('[NEWSLETTER] Respons Argo kosong');
        }

        const bytes = Buffer.isBuffer(raw)
            ? raw
            : Buffer.from(raw);

        const rawText = bytes.toString('latin1');

        // Cari ID newsletter di dalam payload.
        // Contoh: 120363416408901300@newsletter
        const match = rawText.match(
            /120\d{10,}(?:@newsletter)?/
        );

        if (!match) {
            console.error(
                '[NEWSLETTER] ID tidak ditemukan dalam Argo',
                {
                    length: bytes.length,
                    hex: bytes.toString('hex'),
                    preview: rawText.slice(0, 300)
                }
            );

            throw new Error(
                '[NEWSLETTER] ID channel tidak ditemukan dalam respons Argo'
            );
        }

        const newsletterId = match[0].endsWith('@newsletter')
            ? match[0]
            : `${match[0]}@newsletter`;

        console.log(
            '[NEWSLETTER] ID channel ditemukan:',
            newsletterId
        );

        return {
            id: newsletterId,
            state: undefined,
            creation_time: 0,
            name: '',
            nameTime: 0,
            description: '',
            descriptionTime: 0,
            invite: '',
            handle: '',
            picture: null,
            preview: null,
            reaction_codes: undefined,
            subscribers: 0,
            verification: undefined,
            viewer_metadata: undefined
        };
    }

    // Parser JSON untuk respons non-Argo
    const parsed = parseNewsletterResult(node);

    const metadataPath = parsed?.data?.[
        isCreate
            ? XWAPaths.CREATE
            : XWAPaths.NEWSLETTER
    ];

    if (!metadataPath) {
        console.error(
            '[NEWSLETTER] Metadata path tidak ditemukan',
            Object.keys(parsed?.data || {})
        );

        throw new Error(
            'Metadata newsletter tidak ditemukan dalam respons server'
        );
    }

    const thread = metadataPath.thread_metadata || {};
    const name = thread.name || {};
    const description = thread.description || {};
    const settings = thread.settings || {};

    return {
        id: metadataPath.id,
        state: metadataPath.state?.type,
        creation_time: Number(thread.creation_time || 0),
        name: name.text || '',
        nameTime: Number(name.update_time || 0),
        description: description.text || '',
        descriptionTime: Number(description.update_time || 0),
        invite: thread.invite || '',
        handle: thread.handle || '',
        picture: thread.picture?.direct_path || null,
        preview: thread.preview?.direct_path || null,
        reaction_codes: settings.reaction_codes?.value,
        subscribers: Number(thread.subscribers_count || 0),
        verification: metadataPath.verification,
        viewer_metadata: metadataPath.viewer_metadata
    };
};
