import { readFile } from "node:fs/promises";
import path from "node:path";

const resources = {
  employeeTemplate: {
    filename: "Mau_nhap_nhan_vien_AsiaPortal.xlsx",
    contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    disposition: "attachment",
  },
  emailSignature: {
    filename: "Chu_ky_email_AChau.html",
    contentType: "text/html; charset=utf-8",
    disposition: "inline",
  },
} as const;

export type PrivateResourceName = keyof typeof resources;

export const privateResourceService = {
  async read(name: PrivateResourceName) {
    const resource = resources[name];
    // Names come from the fixed route mapping, never from a request path.
    const body = await readFile(path.resolve(process.cwd(), "private-assets", resource.filename));
    return { ...resource, body };
  },
};
