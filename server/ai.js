// AI Planner + Chatbot logic.
//
// PLANNER: There's no live train/bus fare API wired in here, so fares are
// generated with a deterministic estimate (seeded by origin+destination so the
// same inputs always give the same answer) and clearly labeled as ESTIMATES in
// the UI. Swap `estimateTransport` for a real rail/bus API when you have one.
//
// CHATBOT: works out of the box with a rule-based assistant that answers from
// server/data.js (no setup needed). If you set an ANTHROPIC_API_KEY environment
// variable, it automatically upgrades to real AI answers via the Anthropic API.

const TIER_MULTIPLIER = { budget: 0.7, mid: 1, premium: 1.8 }

// Simple deterministic "hash" so the same origin+destination always produces
// the same estimated fare (instead of being random every time).
function seededNumber(seed, min, max) {
  let hash = 0
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0
  }
  return min + (hash % (max - min))
}

function estimateTransport(fromLabel, toLabel, seedKey, tier) {
  const seed = `${fromLabel.toLowerCase().trim()}-${seedKey}`
  const multiplier = TIER_MULTIPLIER[tier] || 1

  const busBase = seededNumber(seed + "-bus", 450, 1400)
  const trainBase = seededNumber(seed + "-train", 600, 2200)
  const busDuration = seededNumber(seed + "-busdur", 8, 20)
  const trainDuration = seededNumber(seed + "-traindur", 6, 16)

  return {
    bus: {
      name: `${fromLabel} → ${toLabel} (AC Sleeper Bus)`,
      pricePerPerson: Math.round(busBase * multiplier),
      durationHours: busDuration,
    },
    train: {
      name: `${fromLabel} → ${toLabel} (AC 3-Tier)`,
      pricePerPerson: Math.round(trainBase * multiplier),
      durationHours: trainDuration,
    },
  }
}

function pickHotel(destination, tier) {
  return destination.hotels.find((h) => h.tier === tier) || destination.hotels[1] || destination.hotels[0]
}

function buildItinerary(destination, days) {
  const { attractions } = destination
  const plan = []
  for (let day = 1; day <= days; day++) {
    if (day === 1) {
      plan.push({ day, title: "Arrival", detail: `Arrive in ${destination.name}, check in to your hotel, and rest up.` })
    } else if (day === days) {
      const spot = attractions[(day - 2) % attractions.length]
      plan.push({ day, title: "Departure", detail: `One last visit to ${spot} or the local market, then check out and head to your return transport.` })
    } else {
      const spot = attractions[(day - 2) % attractions.length]
      plan.push({ day, title: spot, detail: `Spend the day exploring ${spot} and the surrounding area.` })
    }
  }
  return plan
}

function generatePlan({ destination, origin, people, days, tier }) {
  const transport = estimateTransport(origin, destination.name, destination.id, tier)
  const returnTransport = estimateTransport(destination.name, origin, destination.id + "-return", tier)
  const hotel = pickHotel(destination, tier)
  const itinerary = buildItinerary(destination, days)
  const nights = Math.max(days - 1, 1)
  const cabPerDay = Math.round((tier === "budget" ? 700 : tier === "premium" ? 2200 : 1300))

  return {
    destination: { id: destination.id, name: destination.name, season: destination.season, status: destination.status },
    origin,
    people,
    days,
    tier,
    transport,
    returnTransport,
    hotel,
    nights,
    cabNote: `Your hotel can arrange a local cab/taxi for sightseeing — typically around ₹${cabPerDay}/day depending on distance covered. Ask at check-in for their recommended driver.`,
    cabEstimatePerDay: cabPerDay,
    itinerary,
  }
}

// ---------------- Chatbot ----------------

const MONTH_IN_SEASON = (season, month) => {
  // `season` strings look like "Nov–Feb" or "Mar–Jun, Sep–Dec" — check if the
  // current month's short name appears anywhere in the string as a rough,
  // best-effort suitability check (not a real calendar parser).
  const shortMonth = month.toLocaleString("en-US", { month: "short" })
  return season.includes(shortMonth)
}

async function getLiveWeather(lat, lon) {
  try {
    const res = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code`)
    if (!res.ok) throw new Error("Weather service unavailable")
    const data = await res.json()
    const codes = {
      0: "clear sky", 1: "mainly clear", 2: "partly cloudy", 3: "overcast",
      45: "fog", 48: "rime fog",
      51: "light drizzle", 53: "moderate drizzle", 55: "dense drizzle",
      61: "slight rain", 63: "moderate rain", 65: "heavy rain",
      71: "slight snow", 73: "moderate snow", 75: "heavy snow",
      80: "rain showers", 81: "moderate showers", 82: "violent showers",
      95: "thunderstorms", 96: "thunderstorms with hail", 99: "severe thunderstorms",
    }
    return { temp: data.current.temperature_2m, condition: codes[data.current.weather_code] || "conditions unavailable" }
  } catch (err) {
    return null
  }
}

function extractDays(msg) {
  const m = msg.match(/(\d+)\s*-?\s*days?/i)
  return m ? parseInt(m[1], 10) : null
}

function extractPeople(msg) {
  const m = msg.match(/(\d+)\s*(?:people|persons?|pax|travell?ers?|adults?)/i)
  return m ? parseInt(m[1], 10) : null
}

/** Build one comprehensive answer: weather + season fit, hotels by price with
 * ratings, a budget recommendation across all 3 tiers, and a short itinerary. */
async function buildDetailedReply(destination, days, people) {
  const now = new Date()
  const inSeason = MONTH_IN_SEASON(destination.season, now)
  const weather = await getLiveWeather(destination.lat, destination.lon)

  const weatherLine = weather
    ? `Right now it's ${weather.temp}°C with ${weather.condition} in ${destination.name}.`
    : `Live weather isn't available right now.`

  const seasonLine = inSeason
    ? `Good news — this is within ${destination.name}'s recommended season (${destination.season}), so conditions should generally be favorable.`
    : `Heads up — ${destination.name}'s best season is ${destination.season}, and it looks like you may be travelling outside that window. It can still be visited, but check conditions closer to your dates.`

  const advisoryLine = destination.status.level === "normal"
    ? `No active advisories on file: ${destination.status.note}`
    : `⚠ Advisory (${destination.status.level}): ${destination.status.note}`

  const sortedHotels = [...destination.hotels].sort((a, b) => a.pricePerNight - b.pricePerNight)
  const hotelLines = sortedHotels
    .map((h) => `  • ${h.name} — ₹${h.pricePerNight}/night, ${h.tier} tier, ${h.rating}★ (sample rating)`)
    .join("\n")

  const nights = Math.max(days - 1, 1)
  const budgetLines = ["budget", "mid", "premium"]
    .map((tier) => {
      const hotel = destination.hotels.find((h) => h.tier === tier)
      const dailyEstimate = tier === "budget" ? destination.budgetRange.low : tier === "premium" ? destination.budgetRange.high : Math.round((destination.budgetRange.low + destination.budgetRange.high) / 2)
      const total = hotel.pricePerNight * nights + dailyEstimate * days * people
      return `  • ${tier}: ~₹${total.toLocaleString("en-IN")} total (${hotel.name} + food/activities for ${people} for ${days} days)`
    })
    .join("\n")

  const itinerary = buildItinerary(destination, days)
  const itineraryLines = itinerary.map((s) => `  Day ${s.day} — ${s.title}: ${s.detail}`).join("\n")

  return [
    `Here's a detailed look at a ${days}-day trip to ${destination.name} for ${people} ${people > 1 ? "people" : "person"}:`,
    ``,
    `WEATHER & TIMING`,
    weatherLine,
    seasonLine,
    advisoryLine,
    ``,
    `HOTELS (sorted by price)`,
    hotelLines,
    ``,
    `BUDGET RECOMMENDATION (total trip estimate, all styles)`,
    budgetLines,
    ``,
    `SUGGESTED ITINERARY`,
    itineraryLines,
    ``,
    `Want transport options (train vs bus) and a final total too? Try the AI PLANNER in the nav bar — it'll walk you through that part.`,
  ].join("\n")
}

async function ruleBasedReply(message, destinations, hintDestinationId) {
  const msg = message.toLowerCase()

  let mentioned = destinations.find((d) => msg.includes(d.name.toLowerCase()))
  if (!mentioned && hintDestinationId) {
    mentioned = destinations.find((d) => d.id === hintDestinationId)
  }

  if (mentioned) {
    const days = extractDays(msg)
    const people = extractPeople(msg)

    if (days && people) {
      const reply = await buildDetailedReply(mentioned, days, people)
      return { reply, destinationId: mentioned.id }
    }

    const missing = []
    if (!days) missing.push("how many days")
    if (!people) missing.push("how many people")
    return {
      reply: `Happy to put together a full breakdown for ${mentioned.name} — weather fit, hotel options by price, a budget recommendation, and a day-by-day plan. Just tell me ${missing.join(" and ")}.`,
      destinationId: mentioned.id,
    }
  }

  if (msg.includes("hello") || msg.includes("hi") || msg.includes("hey")) {
    return {
      reply: "Hi! Tell me a destination, how many days, and how many people, and I'll give you a full breakdown — weather fit, hotels by price, a budget recommendation, and a day-by-day plan.",
      destinationId: null,
    }
  }

  if (msg.includes("cheap") || msg.includes("budget")) {
    const cheapest = [...destinations].sort((a, b) => a.budgetRange.low - b.budgetRange.low).slice(0, 3)
    return {
      reply: `Some of our most budget-friendly destinations: ${cheapest.map((d) => `${d.name} (from ₹${d.budgetRange.low}/day)`).join(", ")}. Mention one by name to get a full breakdown.`,
      destinationId: null,
    }
  }

  return {
    reply: "Mention a destination (e.g. \"Goa\"), how many days, and how many people — I'll give you weather suitability, hotel options by price, a budget recommendation, and a day-by-day plan.",
    destinationId: null,
  }
}

async function anthropicReply(message, destinations, apiKey, hintDestinationId) {
  const context = destinations
    .map((d) => {
      const hotels = d.hotels.map((h) => `${h.name} (₹${h.pricePerNight}/night, ${h.tier}, ${h.rating}★)`).join("; ")
      const restaurants = d.restaurants.map((r) => `${r.name} (${r.cuisine}, ~₹${r.avgCost}/meal)`).join("; ")
      return `${d.name}: ${d.tagline} Best season: ${d.season}. Daily budget: ₹${d.budgetRange.low}-${d.budgetRange.high}. Advisory: ${d.status.note} Attractions: ${d.attractions.join(", ")}. Nearby: ${d.nearby.join(", ")}. Hotels: ${hotels}. Restaurants: ${restaurants}.`
    })
    .join("\n")

  let liveWeatherNote = ""
  const mentioned = destinations.find((d) => message.toLowerCase().includes(d.name.toLowerCase()))
    || (hintDestinationId && destinations.find((d) => d.id === hintDestinationId))
  if (mentioned) {
    const weather = await getLiveWeather(mentioned.lat, mentioned.lon)
    if (weather) {
      liveWeatherNote = `\nLive weather right now in ${mentioned.name}: ${weather.temp}°C, ${weather.condition}.`
    }
  }

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: "claude-sonnet-4-6",
      max_tokens: 700,
      system: `You are a detailed, helpful travel assistant for the Wanderlust app. Only answer using this destination data (don't invent facts about places not listed):\n${context}${liveWeatherNote}\n\nIf the traveler hasn't said how many days and how many people, ask for both before giving a full plan. Once you know both, give a comprehensive answer covering: whether the timing suits the season and any advisory, hotel options sorted by price with ratings, a budget recommendation, and a short day-by-day itinerary using the listed attractions.`,
      messages: [{ role: "user", content: message }],
    }),
  })

  if (!response.ok) throw new Error(`Anthropic API error: ${response.status}`)
  const data = await response.json()
  const text = data.content?.find((c) => c.type === "text")?.text
  return { reply: text || "Sorry, I couldn't generate a response right now.", destinationId: mentioned ? mentioned.id : null }
}

async function getChatReply(message, destinations, hintDestinationId) {
  const apiKey = process.env.ANTHROPIC_API_KEY
  if (apiKey) {
    try {
      const result = await anthropicReply(message, destinations, apiKey, hintDestinationId)
      return { ...result, mode: "ai" }
    } catch (err) {
      console.error("Anthropic call failed, falling back to rule-based reply:", err.message)
    }
  }
  const result = await ruleBasedReply(message, destinations, hintDestinationId)
  return { ...result, mode: "rules" }
}

module.exports = { generatePlan, getChatReply }
