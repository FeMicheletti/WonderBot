import {
    ChannelType,
    ChatInputCommandInteraction,
    MessageFlags,
    PermissionFlagsBits,
    SlashCommandBuilder,
} from "discord.js";

import logger from "../../../shared/utils/logger.util";
import { WelcomeService } from "../services/welcome.service";

export default {
    data: new SlashCommandBuilder()
        .setName("boas-vindas")
        .setDescription("Gerencia as boas-vindas automáticas")
        .setDefaultMemberPermissions(
            PermissionFlagsBits.ManageGuild
        )

        .addSubcommand((sub) =>
            sub
                .setName("configurar")
                .setDescription(
                    "Configura mensagem e cargo de boas-vindas"
                )
                .addChannelOption((option) =>
                    option
                        .setName("canal")
                        .setDescription(
                            "Canal onde a Wonder enviará a mensagem"
                        )
                        .addChannelTypes(ChannelType.GuildText)
                        .setRequired(true)
                )
                .addRoleOption((option) =>
                    option
                        .setName("cargo")
                        .setDescription(
                            "Cargo atribuído automaticamente"
                        )
                        .setRequired(true)
                )
                .addStringOption((option) =>
                    option
                        .setName("mensagem")
                        .setDescription(
                            "Mensagem de boas-vindas. Use {usuario}, {nome} ou {servidor}"
                        )
                        .setMaxLength(3500)
                        .setRequired(true)
                )
                .addStringOption((option) =>
                    option
                        .setName("titulo")
                        .setDescription("Título do embed")
                        .setMaxLength(200)
                )
                .addStringOption((option) =>
                    option
                        .setName("cor")
                        .setDescription(
                            "Cor HEX. Exemplo: #5865F2"
                        )
                )
                .addStringOption((option) =>
                    option
                        .setName("imagem")
                        .setDescription(
                            "URL HTTPS de uma imagem para o embed"
                        )
                )
        )

        .addSubcommand((sub) =>
            sub
                .setName("ver")
                .setDescription(
                    "Mostra a configuração atual de boas-vindas"
                )
        )

        .addSubcommand((sub) =>
            sub
                .setName("testar")
                .setDescription(
                    "Envia uma prévia sem atribuir cargo"
                )
        )

        .addSubcommand((sub) =>
            sub
                .setName("desativar")
                .setDescription(
                    "Desativa as boas-vindas automáticas"
                )
        ),

    async execute(
        interaction: ChatInputCommandInteraction
    ) {
        await interaction.deferReply({
            flags: MessageFlags.Ephemeral,
        });

        try {
            if (!interaction.guild) {
                return await interaction.editReply({
                    content: "Use esse comando em um servidor.",
                });
            }

            if (
                !interaction.memberPermissions?.has(
                    PermissionFlagsBits.ManageGuild
                )
            ) {
                return await interaction.editReply({
                    content:
                        "Você precisa da permissão Gerenciar Servidor.",
                });
            }

            const subcommand = interaction.options.getSubcommand();

            let result: string;

            switch (subcommand) {
                case "configurar":
                    result = await WelcomeService.configure(
                        interaction
                    );
                    break;

                case "ver":
                    result = WelcomeService.getStatus(
                        interaction.guild.id
                    );
                    break;

                case "testar": {
                    const member =
                        await interaction.guild.members.fetch(
                            interaction.user.id
                        );

                    await WelcomeService.preview(member);

                    result =
                        "✅ Prévia enviada ao canal de boas-vindas! " +
                        "Nenhum cargo foi alterado.";
                    break;
                }

                case "desativar":
                    result = WelcomeService.disable(
                        interaction.guild.id
                    );
                    break;

                default:
                    result = "Subcomando desconhecido.";
            }

            await interaction.editReply({
                content: result,
                allowedMentions: { parse: [] },
            });
        } catch (error) {
            logger.error(
                "[Welcome] Erro ao executar comando:",
                error
            );

            await interaction.editReply({
                content:
                    error instanceof Error
                        ? `❌ ${error.message}`
                        : "❌ Erro ao configurar as boas-vindas.",
                allowedMentions: { parse: [] },
            });
        }
    },
};