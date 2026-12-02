import type { NostrEvent } from "@snort/system"
import { P_TAG_HOST_WHITELIST } from "@/const"

export function findTag(e: NostrEvent | undefined, tag: string) {
  const maybeTag = e?.tags.find(evTag => {
    return evTag[0] === tag
  })
  return maybeTag?.[1]
}

export function getHost(ev: NostrEvent) {
  // The `p` tag [p, hostKey, "", "host"] identifies the presenter.
  // Trust it directly rather than falling back to the event signer (the
  // overseer signs relayed stream events, so the whitelist check would
  // always fail and always show the overseer as the host).
  const ret = ev.tags.find(a => a[0] === "p" && a.length > 3 && a[3].toLowerCase() === "host")?.[1] ?? ev.pubkey
  if (!ret) {
    throw new Error("Invalid host")
  }
  return ret
}

export function getPlaceholder(id: string) {
  return `https://nostr-rs-api.v0l.io/avatar/robots/${id}.webp`
}
