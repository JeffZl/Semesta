import { navMetadata } from "@/features/admin/page-parts";
import { ProfilePage } from "@/features/profile/profile-page";

export const generateMetadata = navMetadata("profile");

export default function Page() {
  return <ProfilePage role="lecturer" />;
}
