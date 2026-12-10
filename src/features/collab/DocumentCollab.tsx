import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { base64ToBytes, bytesToBase64, hexToBytes } from "../../lib/bytes";
import { presenceColor } from "../../lib/presenceColor";
import { currentWriter } from "../../services/collab";
import { getSupabase } from "../../services/supabase";

export type CollabUser = {
  id: string;
  name: string;
  color: string;
};

export type Peer = {
  id: string;
  name: string;
  color: string;
};

type UpdateHandler = (update: Uint8Array) => void;

type CollabValue = {
  documentId: string;
  user: CollabUser | null;
  peers: Peer[];
  setOpenCompartment: (id: string | null) => void;
  broadcastUpdate: (compartmentId: string, update: Uint8Array) => void;
  onUpdate: (compartmentId: string, handler: UpdateHandler) => () => void;
  broadcastAwareness: (compartmentId: string, update: Uint8Array) => void;
  onAwareness: (compartmentId: string, handler: UpdateHandler) => () => void;
  onResync: (handler: () => void) => () => void;
  commentsTick: number;
};

const CollabContext = createContext<CollabValue | null>(null);

export function useCollab() {
  return useContext(CollabContext);
}

type Props = {
  documentId: string;
  onTree: () => void;
  children: ReactNode;
};

export function DocumentCollab({ documentId, onTree, children }: Props) {
  const [user, setUser] = useState<CollabUser | null>(null);
  const [peers, setPeers] = useState<Peer[]>([]);
  const [commentsTick, setCommentsTick] = useState(0);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const presenceRef = useRef({ userId: "", name: "", color: "", compartmentId: null as string | null });
  const updates = useRef(new Map<string, Set<UpdateHandler>>());
  const awareness = useRef(new Map<string, Set<UpdateHandler>>());
  const resync = useRef(new Set<() => void>());
  const onTreeRef = useRef(onTree);
  onTreeRef.current = onTree;

  const subscribe = useCallback((map: Map<string, Set<UpdateHandler>>, id: string, handler: UpdateHandler) => {
    const set = map.get(id) ?? new Set<UpdateHandler>();
    set.add(handler);
    map.set(id, set);
    return () => {
      set.delete(handler);
    };
  }, []);

  const emit = useCallback((map: Map<string, Set<UpdateHandler>>, id: string, update: Uint8Array) => {
    for (const handler of map.get(id) ?? []) handler(update);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void currentWriter()
      .then((writer) => {
        if (cancelled) return;
        const color = presenceColor(writer.id);
        presenceRef.current = { ...presenceRef.current, userId: writer.id, name: writer.name, color };
        setUser({ id: writer.id, name: writer.name, color });
        void channelRef.current?.track(presenceRef.current);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [documentId]);

  useEffect(() => {
    const channel = getSupabase().channel(`document:${documentId}`, {
      config: { broadcast: { self: false } },
    });
    channelRef.current = channel;
    let treeTimer = 0;

    channel.on("broadcast", { event: "yjs" }, ({ payload }) => {
      const body = payload as { compartmentId?: string; update?: string };
      if (!body.compartmentId || !body.update) return;
      emit(updates.current, body.compartmentId, base64ToBytes(body.update));
    });
    channel.on("broadcast", { event: "awareness" }, ({ payload }) => {
      const body = payload as { compartmentId?: string; update?: string };
      if (!body.compartmentId || !body.update) return;
      emit(awareness.current, body.compartmentId, base64ToBytes(body.update));
    });
    channel.on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "compartment_ops", filter: `document_id=eq.${documentId}` },
      (payload) => {
        const row = payload.new as { compartment_id?: string; bytes?: string };
        if (!row.compartment_id || !row.bytes) return;
        emit(updates.current, row.compartment_id, hexToBytes(row.bytes));
      },
    );
    channel.on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "document_ops", filter: `document_id=eq.${documentId}` },
      (payload) => {
        const row = payload.new as { bytes?: string };
        if (!row.bytes) return;
        emit(updates.current, documentId, hexToBytes(row.bytes));
      },
    );
    channel.on(
      "postgres_changes",
      { event: "*", schema: "public", table: "comments", filter: `document_id=eq.${documentId}` },
      () => setCommentsTick((tick) => tick + 1),
    );
    channel.on(
      "postgres_changes",
      { event: "*", schema: "public", table: "compartments", filter: `document_id=eq.${documentId}` },
      () => {
        window.clearTimeout(treeTimer);
        treeTimer = window.setTimeout(() => onTreeRef.current(), 200);
      },
    );
    channel.on("presence", { event: "sync" }, () => {
      const state = channel.presenceState() as Record<
        string,
        { userId?: string; name?: string; color?: string }[]
      >;
      const seen = new Map<string, Peer>();
      for (const entries of Object.values(state)) {
        for (const entry of entries) {
          if (!entry.userId || entry.userId === presenceRef.current.userId || seen.has(entry.userId)) continue;
          seen.set(entry.userId, {
            id: entry.userId,
            name: entry.name || "Quelqu’un",
            color: entry.color || presenceColor(entry.userId),
          });
        }
      }
      setPeers([...seen.values()]);
    });

    channel.subscribe((status) => {
      if (status !== "SUBSCRIBED") return;
      void channel.track(presenceRef.current);
      for (const handler of resync.current) handler();
    });

    return () => {
      window.clearTimeout(treeTimer);
      channelRef.current = null;
      void getSupabase().removeChannel(channel);
    };
  }, [documentId, emit]);

  const value = useMemo<CollabValue>(
    () => ({
      documentId,
      user,
      peers,
      setOpenCompartment: (id) => {
        presenceRef.current = { ...presenceRef.current, compartmentId: id };
        void channelRef.current?.track(presenceRef.current);
      },
      broadcastUpdate: (compartmentId, update) => {
        void channelRef.current?.send({
          type: "broadcast",
          event: "yjs",
          payload: { compartmentId, update: bytesToBase64(update) },
        });
      },
      onUpdate: (compartmentId, handler) => subscribe(updates.current, compartmentId, handler),
      broadcastAwareness: (compartmentId, update) => {
        void channelRef.current?.send({
          type: "broadcast",
          event: "awareness",
          payload: { compartmentId, update: bytesToBase64(update) },
        });
      },
      onAwareness: (compartmentId, handler) => subscribe(awareness.current, compartmentId, handler),
      onResync: (handler) => {
        resync.current.add(handler);
        return () => {
          resync.current.delete(handler);
        };
      },
      commentsTick,
    }),
    [commentsTick, documentId, peers, subscribe, user],
  );

  return <CollabContext.Provider value={value}>{children}</CollabContext.Provider>;
}
