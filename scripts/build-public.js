const fs = require("node:fs");
const path = require("node:path");

const projectRoot = path.resolve(__dirname, "..");
const publicRoot = path.join(projectRoot, "public");
const frontendScripts = new Set(["app.js", "autocare.js", "data.js", "script.js"]);
const assetExtensions = new Set([".gif", ".ico", ".jpg", ".jpeg", ".png", ".svg", ".webp"]);

function copyDirectory(source, destination) {
    for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
        const sourcePath = path.join(source, entry.name);
        const destinationPath = path.join(destination, entry.name);
        if (entry.isDirectory()) {
            copyDirectory(sourcePath, destinationPath);
        } else if (assetExtensions.has(path.extname(entry.name).toLowerCase())) {
            fs.mkdirSync(destination, { recursive: true });
            fs.copyFileSync(sourcePath, destinationPath);
        }
    }
}

fs.rmSync(publicRoot, { recursive: true, force: true });
fs.mkdirSync(publicRoot, { recursive: true });

for (const entry of fs.readdirSync(projectRoot, { withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const extension = path.extname(entry.name).toLowerCase();
    const isPageOrStyle = extension === ".html" || extension === ".css";
    const isFrontendScript = extension === ".js" && frontendScripts.has(entry.name);
    if (isPageOrStyle || isFrontendScript || assetExtensions.has(extension)) {
        fs.copyFileSync(path.join(projectRoot, entry.name), path.join(publicRoot, entry.name));
    }
}

const imagesRoot = path.join(projectRoot, "images");
if (fs.existsSync(imagesRoot)) {
    copyDirectory(imagesRoot, path.join(publicRoot, "images"));
}
