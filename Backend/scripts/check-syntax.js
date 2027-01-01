const fs = require("fs")
const path = require("path")
const { execFileSync } = require("child_process")

const rootDir = path.resolve(__dirname, "..")
const jsFiles = []

function collectJsFiles(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name === "node_modules" || entry.name === ".git") continue
        const fullPath = path.join(dir, entry.name)
        if (entry.isDirectory()) {
            collectJsFiles(fullPath)
        } else if (entry.isFile() && entry.name.endsWith(".js")) {
            jsFiles.push(fullPath)
        }
    }
}

collectJsFiles(rootDir)

let failed = false
for (const file of jsFiles) {
    try {
        execFileSync(process.execPath, [ "--check", file ], { stdio: "inherit" })
    } catch {
        console.error(`Syntax check failed: ${path.relative(rootDir, file)}`)
        failed = true
    }
}

if (failed) {
    process.exit(1)
}

console.log(`Syntax OK (${jsFiles.length} files checked)`)
