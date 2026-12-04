import { Events, GuildMember } from "discord.js";
import logger from "../shared/utils/logger.util";
import { WelcomeService } from "../modules/welcome/services/welcome.service";

export default {
    name: Events.GuildMemberAdd,

    async execute(member: GuildMember) {
        try {
            logger.info(
                `[Welcome] Novo membro: ${member.user.tag} ` +
                `(${member.id}) | Servidor: ${member.guild.name}`
            );

            await WelcomeService.onMemberJoin(member);
        } catch (error) {
            logger.error(
                `[Welcome] Erro ao processar entrada de ${member.id}:`,
                error
            );
        }
    },
};