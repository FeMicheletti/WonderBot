import { Client, EmbedBuilder, PermissionFlagsBits, TextChannel } from "discord.js";
import type { WonderDmPayload } from "./wonder-dm.service";

export type WonderGuildMessagePayload = {
    guildId: string;
    channelId: string;
    mentionUserId?: string;
    mentionRoleId?: string;
    content?: string;
    embed?: WonderDmPayload["embed"];
};

export class WonderGuildMessageError extends Error {
    constructor(message: string, public readonly status: number = 400) {
        super(message);
        this.name = "WonderGuildMessageError";
    }
}

export class WonderGuildMessageService {
    static async send(client: Client, payload: WonderGuildMessagePayload) {
        this.validate(payload);

        // Restringe os servidores e canais autorizados.
        const allowedGuilds = this.getAllowedIds("WONDER_ALLOWED_GUILD_IDS");
        const allowedChannels = this.getAllowedIds("WONDER_ALLOWED_CHANNEL_IDS");

        if (!allowedGuilds.includes(payload.guildId)) throw new WonderGuildMessageError("Servidor não autorizado.", 403);
        if (!allowedChannels.includes(payload.channelId)) throw new WonderGuildMessageError("Canal não autorizado.", 403);

        const guild = client.guilds.cache.get(payload.guildId);

        if (!guild) throw new WonderGuildMessageError("A Wonder não está nesse servidor.", 404);

        const channel = await guild.channels.fetch(payload.channelId).catch(() => null);

        if (!(channel instanceof TextChannel)) throw new WonderGuildMessageError("Canal de texto não encontrado.", 404);

        const botMember = await guild.members.fetchMe();
        const permissions = channel.permissionsFor(botMember);

        if (!permissions?.has(PermissionFlagsBits.ViewChannel) || !permissions.has(PermissionFlagsBits.SendMessages) || (payload.embed && !permissions.has(PermissionFlagsBits.EmbedLinks))) {
            throw new WonderGuildMessageError("A Wonder não tem permissão para enviar essa mensagem.", 403);
        }

        // Verifica se o jogador pertence ao servidor.
        if (payload.mentionUserId) {
            const member = await guild.members.fetch(payload.mentionUserId).catch(() => null);
            if (!member) throw new WonderGuildMessageError("O jogador não está nesse servidor.", 404);
        }

        // Verifica se o cargo pode ser mencionado.
        if (payload.mentionRoleId) {
            const role = await guild.roles.fetch(payload.mentionRoleId).catch(() => null);

            if (!role) throw new WonderGuildMessageError("Cargo não encontrado.", 404);
            if (!role.mentionable &&!permissions.has(PermissionFlagsBits.MentionEveryone)) throw new WonderGuildMessageError("A Wonder não pode mencionar esse cargo.", 403);
        }

        const mentions = [
            payload.mentionUserId ? `<@${payload.mentionUserId}>` : null,
            payload.mentionRoleId ? `<@&${payload.mentionRoleId}>` : null,
            payload.content,
        ].filter(Boolean);

        const content = mentions.join("\n");

        if (content.length > 2000) throw new WonderGuildMessageError("Mensagem ultrapassou 2000 caracteres.");

        const embed = payload.embed ? this.buildEmbed(payload.embed) : undefined;

        const message = await channel.send({
            content: content || undefined,
            embeds: embed ? [embed] : [],
            allowedMentions: {
                parse: [],
                users: payload.mentionUserId ? [payload.mentionUserId] : [],
                roles: payload.mentionRoleId ? [payload.mentionRoleId] : [],
            },
        });

        return {
            success: true,
            guildId: guild.id,
            channelId: channel.id,
            messageId: message.id,
            messageUrl: message.url,
        };
    }

    private static getAllowedIds(envName: string): string[] {
        return (process.env[envName] ?? "").split(",").map((id) => id.trim()).filter(Boolean);
    }

    private static buildEmbed(data: NonNullable<WonderGuildMessagePayload["embed"]>): EmbedBuilder {
        const embed = new EmbedBuilder().setColor(data.color ? parseInt(data.color.slice(1), 16) : 0x5865f2).setTimestamp();

        if (data.title) embed.setTitle(data.title);
        if (data.description) embed.setDescription(data.description);
        if (data.thumbnailUrl) embed.setThumbnail(data.thumbnailUrl);
        if (data.imageUrl) embed.setImage(data.imageUrl);
        if (data.footer) embed.setFooter({ text: data.footer });
        if (data.fields?.length) embed.addFields(data.fields);

        return embed;
    }

    private static validate(payload: WonderGuildMessagePayload): void {
        if (!payload || typeof payload !== "object") throw new WonderGuildMessageError("Payload inválido.");

        const snowflake = /^\d{17,20}$/;

        const ids = [
            payload.guildId,
            payload.channelId,
            payload.mentionUserId,
            payload.mentionRoleId
        ];

        if (ids.some((id) => id !== undefined && (typeof id !== "string" || !snowflake.test(id))) || !payload.guildId || !payload.channelId) {
            throw new WonderGuildMessageError("IDs do Discord inválidos.");
        }

        if (payload.content !== undefined && (typeof payload.content !== "string" || payload.content.length > 2000)) {
            throw new WonderGuildMessageError("Conteúdo inválido.");
        }

        const embed = payload.embed;

        if (embed !== undefined) {
            if (!embed || typeof embed !== "object" || Array.isArray(embed)) throw new WonderGuildMessageError("Embed inválido.");

            const checkText = (value: unknown, max: number, name: string) => {
                if (value !== undefined && (typeof value !== "string" || value.length > max)) throw new WonderGuildMessageError(`${name} inválido.`);
            };

            checkText(embed.title, 256, "Título");
            checkText(embed.description, 4096, "Descrição");
            checkText(embed.footer, 2048, "Rodapé");

            if (embed.color !== undefined && (typeof embed.color !== "string" || !/^#[0-9a-fA-F]{6}$/.test(embed.color))) throw new WonderGuildMessageError("Cor inválida. Use #RRGGBB.");

            for (const url of [embed.imageUrl, embed.thumbnailUrl]) {
                if (url === undefined) continue;

                try {
                    if (typeof url !== "string" || new URL(url).protocol !== "https:") throw new Error();
                } catch {
                    throw new WonderGuildMessageError("As imagens precisam ter URLs HTTPS válidas.");
                }
            }

            if (embed.fields !== undefined && (!Array.isArray(embed.fields) || embed.fields.length > 25)) throw new WonderGuildMessageError("Campos do embed inválidos.");

            for (const field of embed.fields ?? []) {
                if (!field || typeof field.name !== "string" || field.name.length < 1 || field.name.length > 256 || typeof field.value !== "string" || field.value.length < 1 || field.value.length > 1024 || (field.inline !== undefined && typeof field.inline !== "boolean")) {
                    throw new WonderGuildMessageError("Campo do embed inválido.");
                }
            }

            const total = [ embed.title ?? "", embed.description ?? "", embed.footer ?? "", ...(embed.fields ?? []).flatMap((field) => [field.name, field.value])].reduce((sum, value) => sum + value.length, 0);

            if (total > 6000) throw new WonderGuildMessageError("O embed ultrapassou 6000 caracteres.");
        }

        if (!payload.content?.trim() && !payload.mentionUserId && !payload.mentionRoleId && !embed?.title && !embed?.description && !embed?.imageUrl && !embed?.thumbnailUrl && !embed?.fields?.length) {
            throw new WonderGuildMessageError("Informe uma mensagem ou embed.");
        }
    }
}