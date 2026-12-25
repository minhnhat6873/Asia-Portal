import { apiGet } from "./api";

// Public settings say whether self-registration is open (USER_REGISTRATION_ENABLED on the backend).
export interface PublicSiteSettings { userRegistrationEnabled?: boolean; }

export function getPublicSiteSettings(signal?: AbortSignal): Promise<PublicSiteSettings> {
  return apiGet("/user/site-settings", signal);
}
