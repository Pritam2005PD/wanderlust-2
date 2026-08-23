import { Link } from "react-router-dom"

export default function Navbar() {
  return (
    <div className="navbar">
      <div className="navbar-inner container">
        <Link to="/" className="brand">
          Wanderlust<span className="brand-mark">.</span>
        </Link>
        <span className="brand-tagline">Discover · Personalize · Plan · Connect · Book</span>
      </div>
    </div>
  )
}