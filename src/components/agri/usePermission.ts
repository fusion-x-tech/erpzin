import { useAuth } from "@/contexts/AuthContext";

/** السيرفر هو اللي بيمنع فعلا؛ هنا بنخفي الزرار اللي مش هيشتغل */
export function useAgriCan() {
    const { user, permissions } = useAuth();
    const all = Boolean(user?.super_admin) || user?.role?.toLowerCase?.() === "admin" || permissions.includes("*");
    return (action: "create" | "update" | "delete" | "collect" | "refund") => all || permissions.includes(`agri_investment.${action}`);
}
