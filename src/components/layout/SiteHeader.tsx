
import { Link, useNavigate } from "@tanstack/react-router";
import { Menu, X } from "lucide-react";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

const links = [
  { to: "/campaigns", label: "Campaigns" },
] as const;

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState<string | null>(null);
  const [loggedIn, setLoggedIn] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;

    const loadUser = async (userId: string | null) => {
      if (!userId) {
        if (active) {
          setLoggedIn(false);
          setRole(null);
        }
        return;
      }

      const { data } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", userId)
        .maybeSingle();

      if (active) {
        setLoggedIn(true);
        setRole(data?.role ?? null);
      }
    };

    supabase.auth.getSession().then(({ data }) => {
      void loadUser(data.session?.user.id ?? null);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      void loadUser(session?.user.id ?? null);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const dashboard =
    role === "brand"
      ? { to: "/brand", label: "Brand dashboard" }
      : { to: "/creator", label: "Creator dashboard" };

  const navigation = (
    <>
      {links.map((link) => (
        <Link
          key={link.to}
          to={link.to}
          className="rounded-md py-2 text-muted-foreground transition-colors hover:text-foreground"
          activeProps={{ className: "font-semibold text-primary" }}
        >
          {link.label}
        </Link>
      ))}

      {loggedIn ? (
        <>
          <Link to={dashboard.to} className="text-muted-foreground transition-colors hover:text-foreground">
            {dashboard.label}
          </Link>
          <button
            className="text-muted-foreground transition-colors hover:text-foreground"
            onClick={async () => {
              await supabase.auth.signOut();
setOpen(false);
navigate({ to: "/" });
            }}
          >
            Log out
          </button>
        </>
      ) : (
        <>
          <Link to="/login" className="text-muted-foreground transition-colors hover:text-foreground">
            Log in
          </Link>
          <Link to="/signup/brand" className="btn btn-outline py-2">
            I'm a Brand
          </Link>
          <Link to="/signup/creator" className="btn btn-primary py-2">
            I'm a Creator
          </Link>
        </>
      )}
    </>
  );

  return (
    <header className="sticky top-0 z-30 border-b bg-background/90 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 lg:px-8">
        <Link to="/" className="font-display text-xl font-bold tracking-tight">
          Creator<span className="text-primary">Bid</span>
        </Link>

        <nav className="hidden items-center gap-6 text-sm md:flex">
          {navigation}
        </nav>

        <button
          className="md:hidden"
          aria-label="Menu"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? <X /> : <Menu />}
        </button>
      </div>

      {open && (
        <nav
          aria-label="Mobile navigation"
          className="flex flex-col gap-3 border-t bg-background px-5 py-4 text-sm md:hidden"
          onClick={() => setOpen(false)}
        >
          {navigation}
        </nav>
      )}
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t bg-background">
      <div className="mx-auto flex max-w-7xl flex-wrap justify-between gap-3 px-5 py-8 text-sm text-muted-foreground lg:px-8">
        <span>© 2026 CreatorBid</span>
        <span>Creator and brand accounts are connected.</span>
      </div>
    </footer>
  );
}
