"use client";

import Link from "next/link";
import type { Route } from "next";
import { LogOut, UserRound } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";

import CartDropdown from "../cart/CartDropdown";

import { useAuthStore } from "@/store/auth.store";
import { useAccountProfile } from "@/hooks/queries/use-account-dashboard";
import { accountService } from "@/services/account.service";
import MobileMenu from "./MobileMenu";
import MobileSearch from "./MobileSearch";

interface NavbarActionsProps {
  onMenuClick: () => void;
}

export default function NavbarActions({
  onMenuClick,
}: NavbarActionsProps) {
  const storedUser = useAuthStore((state) => state.user);
  const clearUser = useAuthStore((state) => state.logoutUser);
  const profileQuery = useAccountProfile();
  const queryClient = useQueryClient();
  const router = useRouter();
  const user = profileQuery.data
    ? {
        ...profileQuery.data,
        name: profileQuery.data.name ?? storedUser?.name ?? "Customer",
      }
    : storedUser;
  const logoutMutation = useMutation({
    mutationFn: accountService.logout,
    onSuccess: () => {
      clearUser();
      queryClient.removeQueries({ queryKey: ["account"] });
      router.replace("/auth/login" as Route);
      router.refresh();
    },
  });
  const initials = user?.name
    ?.split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("") || "";

  return (
    <div className="flex items-center gap-2">
      {user ? (
        <Link
          href={"/account" as Route}
          aria-label={`Open ${user.name}'s account`}
          title={`${user.name} (${user.email})`}
          className="hidden max-w-48 items-center gap-2 rounded-full border bg-background px-2 py-1.5 transition-colors hover:bg-muted lg:flex"
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
            {initials || <UserRound className="size-4" aria-hidden="true" />}
          </span>
          <span className="truncate pr-2 text-sm font-medium">{user.name}</span>
        </Link>
      ) : (
        profileQuery.isLoading ? (
          <Button className="hidden lg:inline-flex" disabled>
            Checking account...
          </Button>
        ) : (
          <Button asChild className="hidden lg:inline-flex">
            <Link href="/auth/login">Login</Link>
          </Button>
        )
      )}
      {user && (
        <div className="hidden lg:flex lg:flex-col lg:items-end">
          <Button
            variant="outline"
            disabled={logoutMutation.isPending}
            onClick={() => logoutMutation.mutate()}
          >
            <LogOut className="mr-2 size-4" aria-hidden="true" />
            {logoutMutation.isPending ? "Signing out..." : "Sign out"}
          </Button>
          {logoutMutation.isError && (
            <p role="alert" className="absolute mt-11 text-xs text-destructive">
              Could not log out. Please try again.
            </p>
          )}
        </div>
      )}

      {/* Cart */}

      <CartDropdown />
        <MobileSearch/>
      {/* Mobile Menu */}

      <MobileMenu />

    </div>
  );
}