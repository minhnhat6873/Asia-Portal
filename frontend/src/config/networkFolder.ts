import { validateNetworkFolderPath } from "@/lib/networkFolderPath";

export const NETWORK_FOLDER = {
  path: validateNetworkFolderPath(process.env.NEXT_PUBLIC_NETWORK_FOLDER_PATH ?? "\\\\192.168.26.11\\data\\PUBLIC\\1_BOD"),
} as const;
