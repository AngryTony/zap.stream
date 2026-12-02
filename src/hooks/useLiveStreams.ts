import { DAY, N94_LIVE_STREAM, StreamState, WHITELIST } from "@/const"
import { canPlayEvent, findTag, getHost } from "@/utils"
import { unixNow, NostrPrefix } from "@snort/shared"
import { EventKind, type NostrEvent, NostrLink, RequestBuilder, type TaggedNostrEvent } from "@snort/system"
import { SnortContext, useRequestBuilder } from "@snort/system-react"
import { useContext, useMemo } from "react"

export function useSortedStreams(feed: Array<TaggedNostrEvent>, oldest?: number) {
  function sortCreatedAt(a: NostrEvent, b: NostrEvent) {
    return b.created_at > a.created_at ? 1 : -1
  }

  function sortStarts(a: NostrEvent, b: NostrEvent) {
    const aStart = Number(findTag(a, "starts") ?? "0")
    const bStart = Number(findTag(b, "starts") ?? "0")
    return bStart > aStart ? 1 : -1
  }

  const feedSorted = useMemo(() => {
    if (!feed) return []
    const feedSorted = feed
      .filter(a => a.created_at > (oldest ?? unixNow() - 7 * DAY))
      .filter(a => canPlayEvent(a))
      .filter(a => !WHITELIST || WHITELIST.includes(a.pubkey) || WHITELIST.includes(getHost(a)))
    // D1: collapse replaceable events per address (kind:pubkey:d), newest wins
    const deduped = new Map<string, TaggedNostrEvent>()
    for (const e of feedSorted) {
      const addr = `${e.kind}:${e.pubkey}:${findTag(e, "d") ?? ""}`
      const prev = deduped.get(addr)
      if (!prev || e.created_at > prev.created_at) deduped.set(addr, e)
    }
    return [...deduped.values()]
  }, [feed, oldest])

  const live = useMemo(
    () =>
      feedSorted
        .filter(a => {
          try {
            return findTag(a, "status") === StreamState.Live || a.kind === N94_LIVE_STREAM
          } catch {
            return false
          }
        })
        .sort(sortStarts),
    [feedSorted],
  )

  // Load deletion requests for live events to clear cache relay
  const system = useContext(SnortContext)
  const links = useMemo(() => live.map(a => NostrLink.fromEvent(a)), [live])
  const rbDeletes = useMemo(() => {
    const rb = new RequestBuilder("stream-deletes")
    if (system.config.cachingRelay) {
      const aDeletes = links.filter(a => a.type === NostrPrefix.Address)
      if (aDeletes.length > 0) {
        rb.withFilter().replyToLink(aDeletes).kinds([EventKind.Deletion])
      }
      const eDeletes = links.filter(a => a.type === NostrPrefix.Event)
      if (eDeletes.length > 0) {
        rb.withFilter().replyToLink(eDeletes).kinds([EventKind.Deletion])
      }
    }
    return rb
  }, [links, system.config.cachingRelay])
  useRequestBuilder(rbDeletes)

  const planned = feedSorted.filter(a => findTag(a, "status") === StreamState.Planned).sort(sortStarts)
  const ended = feedSorted
    .filter(a => {
      const hasEnded = findTag(a, "status") === StreamState.Ended
      const recording = findTag(a, "recording") ?? ""
      return hasEnded && recording?.length > 0
    })
    .sort(sortCreatedAt)
  return { live, planned, ended }
}
