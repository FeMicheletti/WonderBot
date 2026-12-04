import {
    ChatInputCommandInteraction,
    EmbedBuilder,
    GuildMember,
    PermissionFlagsBits,
    Role,
    TextChannel,
} from "discord.js";

import logger from "../../../shared/utils/logger.util";
import {
    WelcomeConfig,
    WelcomeStorageService,
} from "./welcome-storage.service";

export class WelcomeService {
    static async configure(
        interaction: ChatInputCommandInteraction
    ): Promise<string> {
        const guild = interaction.guild;

        if (!guild) {
            throw new Error(
                "Esse comando só pode ser usado em servidores."
            );
        }

        if (
            !interaction.memberPermissions?.has(
                PermissionFlagsBits.ManageGuild
            )
        ) {
            throw new Error(
                "Você precisa da permissão Gerenciar Servidor."
            );
        }

        const channel = interaction.options.getChannel(
            "canal",
            true
        );

        const role = interaction.options.getRole(
            "cargo",
            true
        );

        const message = interaction.options.getString(
            "mensagem",
            true
        );

        const title = interaction.options.getString("titulo")
            ?? "✨ Bem-vindo(a) ao {servidor}!";

        const color = interaction.options.getString("cor")
            ?? "#5865F2";

        const imageUrl =
            interaction.options.getString("imagem")
            ?? undefined;

        if (!(channel instanceof TextChannel)) {
            throw new Error("Selecione um canal de texto.");
        }

        if (!(role instanceof Role)) {
            throw new Error("Cargo inválido.");
        }

        if (!/^#[0-9a-fA-F]{6}$/.test(color)) {
            throw new Error(
                "Cor inválida. Utilize o formato #5865F2."
            );
        }

        if (imageUrl) {
            try {
                if (new URL(imageUrl).protocol !== "https:") {
                    throw new Error();
                }
            } catch {
                throw new Error(
                    "A imagem precisa ser uma URL HTTPS válida."
                );
            }
        }

        if (role.id === guild.id || role.managed) {
            throw new Error(
                "Não é possível atribuir automaticamente esse cargo."
            );
        }

        // Impede configurar cargos administrativos.
        const dangerousPermissions = [
            PermissionFlagsBits.Administrator,
            PermissionFlagsBits.ManageGuild,
            PermissionFlagsBits.ManageRoles,
            PermissionFlagsBits.ManageChannels,
            PermissionFlagsBits.ManageWebhooks,
            PermissionFlagsBits.KickMembers,
            PermissionFlagsBits.BanMembers,
        ];

        if (
            dangerousPermissions.some((permission) =>
                role.permissions.has(permission)
            )
        ) {
            throw new Error(
                "Por segurança, não é permitido atribuir " +
                "automaticamente cargos com permissões administrativas."
            );
        }

        const botMember = await guild.members.fetchMe();

        if (
            !botMember.permissions.has(
                PermissionFlagsBits.ManageRoles
            )
        ) {
            throw new Error(
                "A Wonder precisa da permissão Gerenciar Cargos."
            );
        }

        if (
            role.comparePositionTo(
                botMember.roles.highest
            ) >= 0
        ) {
            throw new Error(
                "O cargo da Wonder precisa ficar acima " +
                "do cargo que será atribuído."
            );
        }

        const permissions = channel.permissionsFor(botMember);

        if (
            !permissions?.has(PermissionFlagsBits.ViewChannel) ||
            !permissions.has(PermissionFlagsBits.SendMessages) ||
            !permissions.has(PermissionFlagsBits.EmbedLinks)
        ) {
            throw new Error(
                "A Wonder precisa das permissões Ver Canal, " +
                "Enviar Mensagens e Inserir Links nesse canal."
            );
        }

        const config: WelcomeConfig = {
            guildId: guild.id,
            channelId: channel.id,
            roleId: role.id,
            title,
            message,
            color,
            imageUrl,
            updatedBy: interaction.user.id,
            updatedAt: new Date().toISOString(),
        };

        WelcomeStorageService.save(config);

        logger.info(
            `[Welcome] Boas-vindas configuradas em ${guild.id}.`
        );

        return [
            "✅ **Boas-vindas configuradas!**",
            "",
            `**Canal:** ${channel}`,
            `**Cargo automático:** ${role}`,
            `**Título:** ${title}`,
            `**Mensagem:** ${message}`,
            `**Cor:** ${color}`,
            "",
            "Use `/boas-vindas testar` para visualizar o resultado.",
        ].join("\n");
    }

    static getStatus(guildId: string): string {
        const config = WelcomeStorageService.get(guildId);

        if (!config) {
            return "📭 As boas-vindas não estão configuradas.";
        }

        return [
            "📋 **Configuração de boas-vindas**",
            "",
            `**Canal:** <#${config.channelId}>`,
            `**Cargo:** <@&${config.roleId}>`,
            `**Título:** ${config.title}`,
            `**Mensagem:** ${config.message}`,
            `**Cor:** ${config.color}`,
            `**Imagem:** ${config.imageUrl ?? "Nenhuma"}`,
        ].join("\n");
    }

    static disable(guildId: string): string {
        const removed = WelcomeStorageService.remove(guildId);

        return removed
            ? "✅ Sistema de boas-vindas desativado."
            : "As boas-vindas já estavam desativadas.";
    }

    static async onMemberJoin(
        member: GuildMember
    ): Promise<void> {
        if (member.user.bot) return;

        const config = WelcomeStorageService.get(
            member.guild.id
        );

        if (!config) return;

        // Atribuição de cargo e envio da mensagem são
        // independentes: um erro não impede a outra ação.
        try {
            await member.roles.add(
                config.roleId,
                "Cargo automático de boas-vindas da Wonder"
            );

            logger.info(
                `[Welcome] Cargo ${config.roleId} atribuído a ${member.id}.`
            );
        } catch (error) {
            logger.error(
                `[Welcome] Falha ao atribuir cargo a ${member.id}:`,
                error
            );
        }

        await this.sendWelcomeMessage(member, config);
    }

    static async preview(member: GuildMember): Promise<void> {
        const config = WelcomeStorageService.get(
            member.guild.id
        );

        if (!config) {
            throw new Error(
                "As boas-vindas ainda não foram configuradas."
            );
        }

        // Apenas envia a mensagem, sem modificar o cargo.
        await this.sendWelcomeMessage(member, config);
    }

    private static async sendWelcomeMessage(
        member: GuildMember,
        config: WelcomeConfig
    ): Promise<void> {
        const channel = await member.guild.channels
            .fetch(config.channelId)
            .catch(() => null);

        if (!(channel instanceof TextChannel)) {
            logger.warn(
                `[Welcome] Canal ${config.channelId} indisponível.`
            );
            return;
        }

        const render = (text: string) =>
            text
                .replace(/\{usuario\}/gi, `<@${member.id}>`)
                .replace(/\{nome\}/gi, member.user.username)
                .replace(/\{servidor\}/gi, member.guild.name)
                .replace(/\\n/g, "\n");

        const embed = new EmbedBuilder()
            .setTitle(render(config.title).slice(0, 256))
            .setDescription(
                render(config.message).slice(0, 4096)
            )
            .setColor(
                parseInt(config.color.replace("#", ""), 16)
            )
            .setThumbnail(
                member.user.displayAvatarURL({ size: 256 })
            )
            .setFooter({
                text: `${member.guild.name} • Boas-vindas`.slice(
                    0,
                    2048
                ),
            })
            .setTimestamp();

        if (config.imageUrl) {
            embed.setImage(config.imageUrl);
        }

        await channel.send({
            content: `Bem-vindo(a), <@${member.id}>! 🎉`,
            embeds: [embed],
            allowedMentions: {
                parse: [],
                users: [member.id],
            },
        });

        logger.info(
            `[Welcome] Mensagem enviada para ${member.id} em ${member.guild.id}.`
        );
    }
}