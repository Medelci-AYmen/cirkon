import { headers } from "next/headers";
import QRCode from "qrcode";

const QUIET = 4;

/** Le QR ouvre la page de scan du collecteur. Le code peut aussi être tapé à la main. */
export async function QrImage({ code }: { code: string }) {
  const list = await headers();
  const host = list.get("x-forwarded-host") ?? list.get("host") ?? "localhost:3000";
  const protocol = list.get("x-forwarded-proto") ?? "http";
  const { modules } = QRCode.create(`${protocol}://${host}/collecteur/scan?code=${code}`, {
    errorCorrectionLevel: "M",
  });
  const size = modules.size + QUIET * 2;
  let path = "";
  for (let row = 0; row < modules.size; row++) {
    for (let column = 0; column < modules.size; column++) {
      if (modules.get(row, column)) path += `M${column + QUIET} ${row + QUIET}h1v1h-1z`;
    }
  }
  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={`QR code ${code}`}
      shapeRendering="crispEdges"
      className="w-full bg-white"
    >
      <path d={path} fill="#000" />
    </svg>
  );
}

export function TypedCode({ code }: { code: string }) {
  return (
    <>
      <p className="mt-4 text-sm">Sans appareil photo, le collecteur tape ce code :</p>
      <p className="mt-1 font-mono text-2xl font-semibold tracking-widest">{code}</p>
    </>
  );
}

export function QrPanel({ code, title, intro }: { code: string; title: string; intro: string }) {
  return (
    <section className="grid items-center gap-6 bg-surface p-5 sm:grid-cols-[16rem_1fr] sm:p-6 print:hidden">
      <div className="max-w-64">
        <QrImage code={code} />
      </div>
      <div>
        <h2 className="text-xl font-medium tracking-tight">{title}</h2>
        <p className="mt-1 text-muted">{intro}</p>
        <TypedCode code={code} />
      </div>
    </section>
  );
}
