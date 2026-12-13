const fs = require("fs");
const path = require("path");
const { createSeedData } = require("./seed");

const LOCAL_DB_PATH = path.join(__dirname, "local.json");

function readDb() {
    if (!fs.existsSync(LOCAL_DB_PATH)) {
        const seed = createSeedData();
        fs.writeFileSync(LOCAL_DB_PATH, JSON.stringify(seed, null, 2), "utf8");
        return seed;
    }
    return JSON.parse(fs.readFileSync(LOCAL_DB_PATH, "utf8"));
}

function writeDb(data) {
    fs.writeFileSync(LOCAL_DB_PATH, JSON.stringify(data, null, 2), "utf8");
}

module.exports = { readDb, writeDb };
