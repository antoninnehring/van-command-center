import { NextResponse } from "next/server";
import { isConfigured, loadInstallation } from "@/lib/victron-config";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store, max-age=0" };

export async function GET() {
  if (process.env.NEXT_PUBLIC_REMOTE === "1") {   // remote copy: nothing to set up, the Mac holds the config
    return NextResponse.json({ configured: true, source: "remote", config: { installationName: process.env.INSTALLATION_NAME ?? "Victron Dashboard", devices: [] } }, { headers: NO_STORE });
  }
  const config = loadInstallation();
  return NextResponse.json(
    {
      configured: isConfigured(config),
      source: config.source,
      config: {
        installationName: config.installationName,
        devices: config.devices,
      },
    },
    { headers: NO_STORE }
  );
}
