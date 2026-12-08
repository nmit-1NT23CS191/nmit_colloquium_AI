import fs from "node:fs";
import path from "node:path";

const [backendPublicUrl, ...roots] = process.argv.slice(2);

if (!backendPublicUrl || !/^https?:\/\/[^/]+$/.test(backendPublicUrl)) {
    throw new Error("BACKEND_PUBLIC_URL must be an absolute http(s) origin without a trailing slash");
}
if (roots.length === 0) {
    throw new Error("At least one frontend build output directory must be provided");
}

for (const root of roots) {
    if (!fs.existsSync(root)) {
        throw new Error(`Frontend build output not found: ${root}`);
    }

    let count = 0;
    const walk = (directory) => {
        for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
            const file = path.join(directory, entry.name);
            if (entry.isDirectory()) {
                walk(file);
            } else if (/\.(html|js|css|json)$/.test(entry.name)) {
                const text = fs.readFileSync(file, "utf8");
                const occurrences = text.split("http://localhost:8000").length - 1;
                if (occurrences) {
                    fs.writeFileSync(file, text.split("http://localhost:8000").join(backendPublicUrl));
                    count += occurrences;
                }
            }
        }
    };

    walk(root);
    if (!count) {
        throw new Error(`No hardcoded localhost:8000 API URLs were found in ${root}`);
    }
    console.log(`Configured ${count} API URL reference(s) in ${root}.`);
}
