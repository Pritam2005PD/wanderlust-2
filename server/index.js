const express = require("express")
const path = require("path")
const destinations = require("./data")
const { generatePlan, getChatReply } = require("./ai")

const app = express()
const PORT = process.env.PORT || 3000

app.use(express.json())

// Serve the frontend (public/index.html + assets)
app.use(express.static(path.join(__dirname, "..", "public")))

// GET /api/destinations — list all destinations (summary fields only)
app.get("/api/destinations", (req, res) => {
  const summaries = destinations.map((d) => ({
    id: d.id,
    name: d.name,
    image: d.image,
    region: d.region,
    tagline: d.tagline,
    budgetRange: d.budgetRange,
  }))
  res.json(summaries)
})

// GET /api/destinations/:id — full detail for one destination
app.get("/api/destinations/:id", (req, res) => {
  const destination = destinations.find((d) => d.id === req.params.id)
  if (!destination) {
    return res.status(404).json({ error: "Destination not found" })
  }
  res.json(destination)
})

// GET /api/packages — every destination's sample package, flattened
app.get("/api/packages", (req, res) => {
  const packages = destinations.map((d) => ({
    destinationId: d.id,
    destinationName: d.name,
    ...d.package,
  }))
  res.json(packages)
})

// POST /api/ai-plan — generate a train/bus + hotel + day-by-day plan
app.post("/api/ai-plan", async (req, res) => {
  const { destinationId, origin, people, days, tier } = req.body || {}

  if (!destinationId || !origin || !people || !days || !tier) {
    return res.status(400).json({ error: "destinationId, origin, people, days and tier are all required" })
  }

  const destination = destinations.find((d) => d.id === destinationId)
  if (!destination) {
    return res.status(404).json({ error: "Destination not found" })
  }

  const peopleNum = Math.max(1, parseInt(people, 10) || 1)
  const daysNum = Math.max(1, parseInt(days, 10) || 1)
  const validTier = ["budget", "mid", "premium"].includes(tier) ? tier : "mid"

  try {
    const plan = await generatePlan({ destination, origin, people: peopleNum, days: daysNum, tier: validTier })
    res.json(plan)
  } catch (err) {
    res.status(500).json({ error: "Could not generate a plan", detail: err.message })
  }
})

// POST /api/chat — rule-based by default; upgrades to real AI if
// ANTHROPIC_API_KEY is set as an environment variable.
app.post("/api/chat", async (req, res) => {
  const { message, destinationId } = req.body || {}
  if (!message || typeof message !== "string") {
    return res.status(400).json({ error: "message is required" })
  }
  try {
    const result = await getChatReply(message, destinations, destinationId || null)
    res.json(result)
  } catch (err) {
    res.status(500).json({ error: "Chat failed", detail: err.message })
  }
})

// Simple contact endpoint — logs the enquiry (no real email sending in this MVP)
app.post("/api/contact", (req, res) => {
  const { name, email, message } = req.body || {}
  if (!name || !email) {
    return res.status(400).json({ error: "name and email are required" })
  }
  console.log("New contact enquiry:", { name, email, message })
  res.json({ ok: true })
})

app.listen(PORT, () => {
  console.log(`Wanderlust server running at http://localhost:${PORT}`)
})
