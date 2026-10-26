import { Link } from "@tanstack/react-router";
import { Menu, X } from "lucide-react";
import { useState } from "react";

const links = [
  { to: "/campaigns", label: "Campaigns" },
  { to: "/creator", label: "Creator dashboard" },
  { to: "/brand", label: "Brand dashboard" },
] as const;

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  return (
    <header className="border-b bg-background/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
        <Link to="/" className="font-display text-xl font-semibold">
          Creator<span className="text-primary">Bid</span>
        </Link>
        <nav className="hidden items-center gap-6 text-sm md:flex">
          {links.map((l) => (
            <Link key={l.to} to={l.to} className="text-muted-foreground hover:text-foreground" activeProps={{ className: "text-foreground font-semibold" }}>
              {l.label}
            </Link>
          ))}
          <Link to="/login" className="text-muted-foreground hover:text-foreground">Log in</Link>
          <Link to="/signup/brand" className="btn btn-outline py-2">I'm a Brand</Link>
          <Link to="/signup/creator" className="btn btn-primary py-2">I'm a Creator</Link>
        </nav>
        <button className="md:hidden" aria-label="Menu" onClick={() => setOpen(!open)}>
          {open ? <X /> : <Menu />}
        </button>
      </div>
      {open && (
        <nav className="flex flex-col gap-3 border-t px-5 py-4 text-sm md:hidden" onClick={() => setOpen(false)}>
          {links.map((l) => <Link key={l.to} to={l.to}>{l.label}</Link>)}
          <Link to="/login">Log in</Link>
          <div className="flex gap-2 pt-2">
            <Link to="/signup/brand" className="btn btn-outline flex-1">I'm a Brand</Link>
            <Link to="/signup/creator" className="btn btn-primary flex-1">I'm a Creator</Link>
          </div>
        </nav>
      )}
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t">
      <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-3 px-5 py-8 text-sm text-muted-foreground">
        <span>© 2026 CreatorBid</span>
        <span>Preview build: accounts and saving are not connected yet.</span>
      </div>
    </footer>
  );
}
