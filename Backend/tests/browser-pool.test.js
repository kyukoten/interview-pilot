const { test, describe } = require("node:test")
const assert = require("node:assert/strict")
const EventEmitter = require("node:events")
const Module = require("node:module")
const path = require("node:path")

let launchCount = 0
let closedCount = 0
let pagesOpened = 0
let pagesClosed = 0
let currentBrowser = null

function createFakeBrowser() {
    const emitter = new EventEmitter()
    let connected = true
    return Object.assign(emitter, {
        isConnected: () => connected,
        newPage: async () => {
            pagesOpened += 1
            return {
                setJavaScriptEnabled: async () => {},
                setRequestInterception: async () => {},
                on: () => {},
                setContent: async () => {
                    await new Promise(r => setTimeout(r, 15))
                },
                pdf: async () => Buffer.from("%PDF-1.4 pooled"),
                close: async () => { pagesClosed += 1 }
            }
        },
        close: async () => {
            connected = false
            closedCount += 1
            emitter.emit("disconnected")
        },
        simulateDisconnect: () => {
            connected = false
            emitter.emit("disconnected")
        }
    })
}

const origLoad = Module._load
Module._load = function (request, parent, isMain) {
    if (request === "puppeteer") {
        return {
            launch: async () => {
                launchCount += 1
                await new Promise(r => setTimeout(r, 10))
                currentBrowser = createFakeBrowser()
                return currentBrowser
            }
        }
    }
    return origLoad.apply(this, arguments)
}

const { generateResumePdf, closeSharedBrowser } = require(path.join(__dirname, "../src/services/ai.service.js"))

describe("Shared Puppeteer browser pool", () => {
    test("concurrent PDF renders share a single browser and close every page", async () => {
        const cachedData = { name: "Jane Doe", email: "jane@example.com" }
        const [ r1, r2 ] = await Promise.all([
            generateResumePdf({ cachedData }),
            generateResumePdf({ cachedData })
        ])

        assert.equal(launchCount, 1)
        assert.equal(pagesOpened, 2)
        assert.equal(pagesClosed, 2)
        assert.ok(r1.pdfBuffer.toString().startsWith("%PDF-1.4"))
        assert.ok(r2.pdfBuffer.toString().startsWith("%PDF-1.4"))
    })

    test("relaunches cleanly if the shared browser disconnects", async () => {
        const cachedData = { name: "Jane Doe", email: "jane@example.com" }
        currentBrowser.simulateDisconnect()

        await generateResumePdf({ cachedData })
        assert.equal(launchCount, 2)
        assert.equal(pagesOpened, 3)
        assert.equal(pagesClosed, 3)

        await closeSharedBrowser()
        assert.equal(closedCount, 1)
    })
})
