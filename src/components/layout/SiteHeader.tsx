import { Link, useNavigate } from "@tanstack/react-router";
import { LogOut, Menu, Search, UserRound, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { CREATOR_AVATAR_BUCKET } from "@/lib/creator-profile";
import { supabase } from "@/lib/supabase";

const links = [{ to: "/campaigns", label: "Campaigns" }] as const;

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [role, setRole] = useState<string | null>(null);
  const [loggedIn, setLoggedIn] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;

    const loadUser = async (userId: string | null) => {
      if (!userId) {
        if (active) {
          setLoggedIn(false);
          setRole(null);
          setAvatarUrl(null);
        }
        return;
      }

      const { data: account } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", userId)
        .maybeSingle();
      const creatorProfile =
        account?.role === "creator"
          ? await supabase
              .from("creator_profiles")
              .select("avatar_path")
              .eq("id", userId)
              .maybeSingle()
          : null;

      if (active) {
        setLoggedIn(true);
        setRole(account?.role ?? null);
        const path = creatorProfile?.data?.avatar_path;
        setAvatarUrl(
          path
            ? supabase.storage.from(CREATOR_AVATAR_BUCKET).getPublicUrl(path).data.publicUrl
            : null,
        );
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

  function submitCampaignSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void navigate({ to: "/campaigns", search: { q: searchQuery.trim() } });
    setOpen(false);
    setSearchOpen(false);
  }

  const campaignSearch = (className: string) => (
    <form
      role="search"
      aria-label="Search campaigns"
      onSubmit={submitCampaignSearch}
      className={className}
    >
      <Search aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      <input
        type="search"
        value={searchQuery}
        onChange={(event) => setSearchQuery(event.target.value)}
        placeholder="Search campaigns..."
        aria-label="Search campaigns..."
        className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
      />
    </form>
  );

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
        <Link
          to={dashboard.to}
          className="text-muted-foreground transition-colors hover:text-foreground"
        >
          {dashboard.label}
        </Link>
      ) : (
        <>
          <Link
            to="/login"
            className="text-muted-foreground transition-colors hover:text-foreground"
          >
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
      <div className="mx-auto flex max-w-7xl items-center gap-4 px-5 py-3 lg:px-8">
        <Link to="/" className="shrink-0 font-display text-xl font-bold tracking-tight">
          Creator<span className="text-primary">Bid</span>
        </Link>

        {campaignSearch(
          "hidden w-72 shrink-0 items-center gap-2 rounded-xl border bg-white px-3 py-2.5 lg:flex",
        )}

        <nav className="hidden items-center gap-6 text-sm md:flex">{navigation}</nav>

        <div className="ml-auto flex shrink-0 items-center gap-2">
          <button
            type="button"
            className="inline-flex size-10 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-primary focus-visible:ring-2 focus-visible:ring-ring md:inline-flex lg:hidden"
            aria-label={searchOpen ? "Close campaign search" : "Open campaign search"}
            aria-expanded={searchOpen}
            onClick={() => setSearchOpen(!searchOpen)}
          >
            <Search aria-hidden="true" className="size-5" />
          </button>

          {loggedIn && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label="Open account menu"
                  className="flex size-10 items-center justify-center overflow-hidden rounded-full border border-border bg-white text-muted-foreground transition hover:border-primary hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {avatarUrl ? (
                    <img src={avatarUrl} alt="" className="size-full object-cover" />
                  ) : (
                    <UserRound aria-hidden="true" className="size-5" />
                  )}
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                side="bottom"
                align="end"
                sideOffset={10}
                avoidCollisions
                className="w-52"
              >
                {role === "creator" && (
                  <>
                    <DropdownMenuItem asChild>
                      <Link to="/creator" search={{ edit: false }}>
                        My Profile
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link to="/creator" search={{ edit: true }}>
                        Edit Profile
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                  </>
                )}
                <DropdownMenuItem
                  onSelect={(event) => {
                    event.preventDefault();
                    void (async () => {
                      await supabase.auth.signOut();
                      setOpen(false);
                      await navigate({ to: "/" });
                    })();
                  }}
                >
                  <LogOut aria-hidden="true" />
                  Log Out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}

          <button
            className="md:hidden"
            aria-label="Menu"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {open ? <X /> : <Menu />}
          </button>
        </div>
      </div>

      {searchOpen && (
        <div className="border-t px-5 py-3 lg:hidden">
          {campaignSearch("flex items-center gap-2 rounded-xl border bg-white px-3 py-2.5")}
        </div>
      )}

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
