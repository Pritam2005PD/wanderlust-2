const express = require("express")
const path = require("path")
const destinations = require("./data")

const app = express()
const PORT = process.env.PORT || 3000

app.use(express.json())

// Serve the frontend (index.html + assets live in the project root)
app.use(express.static(__dirname))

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
