import fs from "fs";
import path from "path";

export type WelcomeConfig = {
    guildId: string;
    channelId: string;
    roleId: string;
    title: string;
    message: string;
    color: string;
    imageUrl?: string;
    updatedBy: string;
    updatedAt: string;
};

export class WelcomeStorageService {
    private static readonly DATA_DIR = path.resolve(
        process.cwd(),
        "src",
        "storage",
        "data"
    );

    private static readonly FILE_PATH = path.join(
        this.DATA_DIR,
        "boas-vindas.data.json"
    );

    private static ensureFile(): void {
        fs.mkdirSync(this.DATA_DIR, { recursive: true });

        if (!fs.existsSync(this.FILE_PATH)) {
            fs.writeFileSync(this.FILE_PATH, "[]", "utf8");
        }
    }

    static getAll(): WelcomeConfig[] {
        this.ensureFile();

        const content = fs.readFileSync(
            this.FILE_PATH,
            "utf8"
        );

        const data = JSON.parse(content);

        if (!Array.isArray(data)) {
            throw new Error(
                "O arquivo boas-vindas.data.json é inválido."
            );
        }

        return data as WelcomeConfig[];
    }

    static get(guildId: string): WelcomeConfig | undefined {
        return this.getAll().find(
            (config) => config.guildId === guildId
        );
    }

    static save(config: WelcomeConfig): void {
        const configs = this.getAll().filter(
            (item) => item.guildId !== config.guildId
        );

        configs.push(config);

        fs.writeFileSync(
            this.FILE_PATH,
            JSON.stringify(configs, null, 2),
            "utf8"
        );
    }

    static remove(guildId: string): boolean {
        const configs = this.getAll();

        const filtered = configs.filter(
            (item) => item.guildId !== guildId
        );

        if (filtered.length === configs.length) {
            return false;
        }

        fs.writeFileSync(
            this.FILE_PATH,
            JSON.stringify(filtered, null, 2),
            "utf8"
        );

        return true;
    }
}