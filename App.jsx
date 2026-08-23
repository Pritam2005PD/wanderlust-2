import { Routes, Route } from "react-router-dom"
import Navbar from "./components/Navbar.jsx"
import Home from "./components/Home.jsx"
import DestinationDetail from "./components/DestinationDetail.jsx"

export default function App() {
  return (
    <>
      <Navbar />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/destination/:id" element={<DestinationDetail />} />
      </Routes>
      <footer>
        WANDERLUST MVP · Sample data for demo purposes · Discover → Personalize → Plan → Connect → Book
      </footer>
    </>
  )
}