import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { PHONE_POLL_MS } from "../config.ts";
import { useI18n } from "../i18n/index.tsx";
import { closePhones, openPhone, pairPhone, phoneLink, readPhone, takeLinkKey } from "../lib/phone.ts";
import type { PairResult, PhoneState } from "../lib/phone.ts";
import { qrCode } from "../lib/qr.ts";
import { Notice } from "./ui.tsx";

function Qr({ text, label }: { text: string; label: string }) {
  const path = useMemo(() => qrCode(text).flatMap((row, y) => row.flatMap((dark, x) => (dark ? [`M${x + 4} ${y + 4}h1v1h-1z`] : []))).join(""), [text]);
  return <svg className="qr" viewBox="0 0 41 41" role="img" aria-label={label} shapeRendering="crispEdges"><path d="M0 0h41v41H0z" fill="#fff" /><path d={path} fill="#000" /></svg>;
}

/** No PC: liga telemóveis à app, com um QR, um código ou um link. */
export function PhonePanel() {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState<PhoneState | null>(null);
  const [offline, setOffline] = useState(false);
  const [chosen, setChosen] = useState("");
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  const show = (next: PhoneState | null) => { setOffline(!next); if (next) setPhone(next); };
  const start = () => { setCopied(null); void openPhone().then(show); };

  const on = phone?.state === "on";
  useEffect(() => {
    if (!open) return;
    let live = true;
    const read = (first = false) => void readPhone().then((next) => {
      if (!live) return;
      show(next);
      // Já ligado antes: dá logo um código para outro telemóvel.
      if (first && next?.state === "on" && !next.code) start();
    });
    read(true);
    const timer = setInterval(read, PHONE_POLL_MS);
    return () => { live = false; clearInterval(timer); };
  }, [open]);

  if (!open) return <p className="phone-open"><button type="button" className="ghost" onClick={() => setOpen(true)}>{t.phone.open}</button></p>;
  const address = phone && (phone.addresses.includes(chosen) ? chosen : phone.addresses[0]);
  const link = address && phone.key ? phoneLink(address, phone.key) : null;
  return (
    <section className="notice phone" aria-labelledby="phone-title">
      <h2 id="phone-title">{t.phone.open}</h2>
      {offline && <Notice tone="error">{t.phone.offline}</Notice>}
      {phone && !on && (
        <>
          <p>{t.phone.about}</p>
          {phone.state === "waiting" ? <p role="status">{t.phone.waiting}</p> : <p><button type="button" className="ghost primary" onClick={start}>{t.phone.start}</button></p>}
          {(phone.state === "refused" || phone.state === "failed") && <p role="alert">{t.phone[phone.state]}</p>}
        </>
      )}
      {on && !address && <p role="alert">{t.phone.noNetwork}</p>}
      {on && address && link && (
        <div className="phone-ways">
          <Qr text={link} label={t.phone.qr} />
          <div>
            <p>{t.phone.scan}</p>
            <p>{t.phone.type}</p>
            <p className="phone-code"><b>{address}:5174</b> <b>{phone.code}</b></p>
            {phone.addresses.length > 1 && (
              <p><label>{t.phone.other} <select value={address} onChange={(e) => setChosen(e.target.value)}>{phone.addresses.map((a) => <option key={a}>{a}</option>)}</select></label></p>
            )}
            <p><button type="button" className="ghost" onClick={() => void navigator.clipboard.writeText(link).then(() => setCopied("yes"), () => setCopied("no"))}>{t.phone.copy}</button>{" "}
              <span role="status">{copied && t.phone.copied[copied]}</span></p>
            <p className="hint">{t.phone.expires}</p>
          </div>
        </div>
      )}
      {on && address && !link && <p><button type="button" className="ghost primary" onClick={start}>{t.phone.again}</button></p>}
      {on && <p>{t.phone.count(phone.phones)}</p>}
      <div className="mark-buttons">
        {on && <button type="button" className="ghost" onClick={() => void closePhones().then(() => readPhone()).then(show)}>{t.phone.stop}</button>}
        <button type="button" className="ghost" onClick={() => { setOpen(false); setCopied(null); }}>{t.common.close}</button>
      </div>
    </section>
  );
}

const reload = () => location.reload();
/** No telemóvel, antes de o PC o aceitar. Com o QR ou o link não é preciso escrever nada. */
export function PairForm() {
  const { t } = useI18n();
  const [key] = useState(takeLinkKey);
  const [code, setCode] = useState("");
  const [result, setResult] = useState<PairResult | "busy" | null>(key ? "busy" : null);
  const pair = (secret: string) => { setResult("busy"); void pairPhone(secret).then((r) => { if (r === "ok") reload(); else setResult(r); }); };
  useEffect(() => { if (key) pair(key); }, [key]);
  const digits = code.replace(/\D/g, "");
  const submit = (e: FormEvent) => { e.preventDefault(); setCode(""); pair(digits); };
  return (
    <form className="intro" onSubmit={submit}>
      <h1>{t.phone.pairTitle}</h1>
      <p><label htmlFor="phone-code">{t.phone.pairText}</label></p>
      <p className="phone-pair">
        <input id="phone-code" value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="off" maxLength={7} placeholder="000000" />
        <button type="submit" className="ghost primary" disabled={digits.length !== 6 || result === "busy"}>{t.phone.pair}</button>
      </p>
      {result === "busy" ? <p role="status">{t.app.reading}</p> : result && result !== "ok" && <Notice tone="error">{t.phone.errors[result]}</Notice>}
    </form>
  );
}
