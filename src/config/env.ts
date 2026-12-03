import dotenv from "dotenv";

function required(name:string): string {
    const value = process.env[name];
    if (!value) throw new Error(`Variável de ambiente obrigatória ausente: ${name}`);
    return value;
}

dotenv.config();

const env = {
    discordToken: required('DISCORD_TOKEN'),
    clientId: required('CLIENT_ID'),
    guildId: required('GUILD_ID'),
    ownerId: required("OWNER_ID"),
    alertChannelId: process.env.ALERT_CHANNEL_ID || null,
    debug: process.env.DEBUG === "true",
    wonderApiPort: parseInt(required("WONDER_API_PORT"), 10),
    wonderApiKey: required("WONDER_API_KEY")
};

export default env;