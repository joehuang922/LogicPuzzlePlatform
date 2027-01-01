import { Routes, Route, Link, useParams } from "react-router-dom";
import Home from "./pages/Home";
import Play from "./pages/Play";
import Sandbox from "./pages/Sandbox";
import Admin from "./pages/Admin";
import NonogramStrips from "./pages/NonogramStrips";
import RelayParse from "./pages/RelayParse";
import AdminDashboard from "./pages/AdminDashboard";
import Profile from "./pages/Profile";
import { useIsMobile } from "./hooks/useIsMobile";

/** A fresh Play page per puzzle: "Next in relay" moves between puzzles on the same route. */
function KeyedPlay() {
  const { id } = useParams<{ id: string }>();
  return <Play key={id} />;
}

export default function App() {
  const isMobile = useIsMobile();
  return (
    <div style={{ maxWidth: 960, margin: "0 auto", padding: isMobile ? "1rem" : "2rem" }}>
      <h1 style={{ fontSize: isMobile ? "1.4rem" : undefined }}>Logic Puzzle Platform</h1>
      <nav style={{ marginBottom: "1.5rem" }}>
        <Link to="/">Home</Link> | <Link to="/profile">Profile</Link> | <Link to="/admin">Admin</Link>
      </nav>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/play/:id" element={<KeyedPlay />} />
        <Route path="/sandbox" element={<Sandbox />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="/admin/dashboard" element={<AdminDashboard />} />
        <Route path="/admin/nonogram-strips" element={<NonogramStrips />} />
        <Route path="/admin/relay" element={<RelayParse />} />
      </Routes>
    </div>
  );
}
