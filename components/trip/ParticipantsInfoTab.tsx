"use client";

import { useMemo, useRef, useState, type FormEvent } from "react";
import {
  ArrowLeftRight,
  Backpack,
  BedDouble,
  Check,
  CircleHelp,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import type { ChecklistItem, Participant, Trip } from "@/types/database";
import { getAvatarColor, getInitials } from "@/lib/utils";

interface ParticipantsInfoTabProps {
  trip: Trip;
  participants: Participant[];
  checklists: ChecklistItem[];
  onLocalParticipantUpsert: (participant: Participant) => void;
  onLocalChecklistUpsert: (item: ChecklistItem) => void;
  onLocalChecklistDelete: (id: string) => void;
  onNotify: (text: string, variant?: "success" | "error") => void;
}

export function ParticipantsInfoTab({
  trip,
  participants,
  checklists,
  onLocalParticipantUpsert,
  onLocalChecklistUpsert,
  onLocalChecklistDelete,
  onNotify,
}: ParticipantsInfoTabProps) {
  // Inline allocation_note edit state
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [savingNoteId, setSavingNoteId] = useState<string | null>(null);

  // Add new participant state
  const [newParticipantName, setNewParticipantName] = useState("");
  const [addingParticipant, setAddingParticipant] = useState(false);

  // Add new checklist item state
  const [newItemName, setNewItemName] = useState("");
  const [newItemAssignee, setNewItemAssignee] = useState<string>("");
  const [addingChecklist, setAddingChecklist] = useState(false);
  const [busyChecklistId, setBusyChecklistId] = useState<string | null>(null);
  const [reassigningId, setReassigningId] = useState<string | null>(null);
  const checklistInputRef = useRef<HTMLInputElement>(null);

  const checkedCount = checklists.filter((c) => c.is_checked).length;

  const groupedChecklists = useMemo(() => {
    const participantIds = new Set(participants.map((p) => p.id));
    const groups: Array<{
      key: string;
      participant: Participant | null;
      items: ChecklistItem[];
    }> = [];

    for (const participant of participants) {
      const items = checklists.filter(
        (item) => item.assigned_to === participant.id,
      );
      if (items.length > 0) {
        groups.push({
          key: participant.id,
          participant,
          items,
        });
      }
    }

    const unassignedItems = checklists.filter(
      (item) => !item.assigned_to || !participantIds.has(item.assigned_to),
    );
    if (unassignedItems.length > 0) {
      groups.push({
        key: "__unassigned__",
        participant: null,
        items: unassignedItems,
      });
    }

    return groups;
  }, [checklists, participants]);

  const focusAddForPic = (participantId: string) => {
    setNewItemAssignee(participantId);
    checklistInputRef.current?.focus();
    checklistInputRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  };

  // --- Participant Allocation Note Inline Edit ---
  const startEditNote = (participant: Participant) => {
    setEditingNoteId(participant.id);
    setNoteDraft(participant.allocation_note ?? "");
  };

  const cancelEditNote = () => {
    setEditingNoteId(null);
    setNoteDraft("");
  };

  const saveAllocationNote = async (participant: Participant) => {
    const cleaned = noteDraft.trim() || null;
    setSavingNoteId(participant.id);

    // Optimistic update
    onLocalParticipantUpsert({ ...participant, allocation_note: cleaned });

    const { data, error } = await supabase
      .from("participants")
      .update({ allocation_note: cleaned })
      .eq("id", participant.id)
      .select("*")
      .single();

    setSavingNoteId(null);

    if (error || !data) {
      onLocalParticipantUpsert(participant);
      onNotify(
        `Gagal menyimpan catatan: ${error?.message ?? "Unknown error"}`,
        "error",
      );
      return;
    }

    onLocalParticipantUpsert(data);
    setEditingNoteId(null);
    setNoteDraft("");
    onNotify(`Catatan untuk ${participant.name} diperbarui.`);
  };

  // --- Add Participant ---
  const handleAddParticipant = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = newParticipantName.trim();
    if (!cleaned) return;

    setAddingParticipant(true);
    const { data, error } = await supabase
      .from("participants")
      .insert({
        trip_id: trip.id,
        name: cleaned,
        allocation_note: null,
      })
      .select("*")
      .single();

    setAddingParticipant(false);

    if (error || !data) {
      onNotify(
        `Gagal menambah peserta: ${error?.message ?? "Unknown error"}`,
        "error",
      );
      return;
    }

    onLocalParticipantUpsert(data);
    setNewParticipantName("");
    onNotify(`${data.name} ditambahkan ke rombongan!`);
  };

  // --- Checklist Operations ---
  const handleAddChecklist = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = newItemName.trim();
    if (!cleaned) return;

    setAddingChecklist(true);
    const { data, error } = await supabase
      .from("checklists")
      .insert({
        trip_id: trip.id,
        item_name: cleaned,
        assigned_to: newItemAssignee || null,
        is_checked: false,
      })
      .select("*")
      .single();

    setAddingChecklist(false);

    if (error || !data) {
      onNotify(
        `Gagal menambah perlengkapan: ${error?.message ?? "Unknown error"}`,
        "error",
      );
      return;
    }

    onLocalChecklistUpsert(data);
    setNewItemName("");
    onNotify("Perlengkapan ditambahkan ke checklist.");
    checklistInputRef.current?.focus();
  };

  const handleToggleChecklist = async (item: ChecklistItem) => {
    const nextChecked = !item.is_checked;
    onLocalChecklistUpsert({ ...item, is_checked: nextChecked });

    const { error } = await supabase
      .from("checklists")
      .update({ is_checked: nextChecked })
      .eq("id", item.id);

    if (error) {
      onLocalChecklistUpsert(item);
      onNotify(`Gagal mengubah checklist: ${error.message}`, "error");
    }
  };

  const handleReassignChecklist = async (
    item: ChecklistItem,
    assignedTo: string,
  ) => {
    const nextAssignee = assignedTo || null;
    setReassigningId(null);
    onLocalChecklistUpsert({ ...item, assigned_to: nextAssignee });

    const { error } = await supabase
      .from("checklists")
      .update({ assigned_to: nextAssignee })
      .eq("id", item.id);

    if (error) {
      onLocalChecklistUpsert(item);
      onNotify(`Gagal memperbarui penugasan: ${error.message}`, "error");
    }
  };

  const handleDeleteChecklist = async (item: ChecklistItem) => {
    setBusyChecklistId(item.id);
    const { error } = await supabase
      .from("checklists")
      .delete()
      .eq("id", item.id);

    setBusyChecklistId(null);

    if (error) {
      onNotify(`Gagal menghapus item: ${error.message}`, "error");
      return;
    }

    onLocalChecklistDelete(item.id);
    onNotify("Item dihapus dari checklist.");
  };

  return (
    <section className="space-y-4">
      {/* Section 1: Participants & Room/Vehicle Allocation */}
      <div className="overflow-hidden rounded-3xl bg-white shadow-xs ring-1 ring-slate-200/80">
        <div className="border-b border-slate-100 px-4 py-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <Users className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Peserta &amp; Pembagian Kamar/Kendaraan
                </h2>
                <p className="text-xs text-slate-500">
                  Klik catatan di bawah nama peserta untuk edit langsung.
                </p>
              </div>
            </div>
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
              {participants.length}
            </span>
          </div>
        </div>

        <ul className="divide-y divide-slate-100">
          {participants.map((participant) => {
            const isEditing = editingNoteId === participant.id;
            const isSaving = savingNoteId === participant.id;

            return (
              <li key={participant.id} className="px-4 py-3.5">
                <div className="flex items-start gap-3">
                  <span
                    className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-xs font-extrabold ${getAvatarColor(participant.id)}`}
                  >
                    {getInitials(participant.name)}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-bold text-slate-900">
                        {participant.name}
                      </p>
                      {!isEditing && (
                        <button
                          type="button"
                          onClick={() => startEditNote(participant)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-emerald-700 transition hover:bg-emerald-50"
                        >
                          <Pencil className="h-3 w-3" />
                          Edit Info
                        </button>
                      )}
                    </div>

                    {isEditing ? (
                      <div className="mt-2 flex items-center gap-1.5">
                        <input
                          type="text"
                          autoFocus
                          value={noteDraft}
                          onChange={(e) => setNoteDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              void saveAllocationNote(participant);
                            } else if (e.key === "Escape") {
                              cancelEditNote();
                            }
                          }}
                          placeholder="Cth: Kamar 201 · Mobil Avanza B (Supir)"
                          className="min-w-0 flex-1 rounded-xl border border-emerald-400 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-emerald-500/10"
                        />
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => void saveAllocationNote(participant)}
                          aria-label="Simpan catatan"
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white transition hover:bg-emerald-500 disabled:opacity-50"
                        >
                          {isSaving ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Check className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={cancelEditNote}
                          aria-label="Batal edit"
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => startEditNote(participant)}
                        className="mt-1 flex w-full items-center gap-1.5 rounded-lg py-0.5 text-left text-xs transition hover:text-emerald-700"
                      >
                        <BedDouble className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        {participant.allocation_note ? (
                          <span className="text-slate-600">
                            {participant.allocation_note}
                          </span>
                        ) : (
                          <span className="italic text-slate-400">
                            Tambah catatan kamar / kendaraan...
                          </span>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>

        {/* Quick Add Participant */}
        <form
          onSubmit={handleAddParticipant}
          className="flex gap-2 border-t border-slate-100 bg-slate-50/70 p-3.5"
        >
          <div className="relative min-w-0 flex-1">
            <UserPlus className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={newParticipantName}
              onChange={(e) => setNewParticipantName(e.target.value)}
              placeholder="Tambah peserta baru..."
              className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-4 focus:ring-emerald-500/10"
            />
          </div>
          <button
            type="submit"
            disabled={addingParticipant || !newParticipantName.trim()}
            className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-slate-800 disabled:opacity-40"
          >
            {addingParticipant ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            Tambah
          </button>
        </form>
      </div>

      {/* Section 2: Checklist Perlengkapan Bersama */}
      <div className="overflow-hidden rounded-3xl bg-white shadow-xs ring-1 ring-slate-200/80">
        <div className="border-b border-slate-100 px-4 py-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
                <Backpack className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Checklist Perlengkapan Bersama
                </h2>
                <p className="text-xs text-slate-500">
                  {checklists.length === 0
                    ? "Catat barang bawaan grup & penanggung jawabnya."
                    : `${checkedCount} dari ${checklists.length} perlengkapan siap`}
                </p>
              </div>
            </div>
            {checklists.length > 0 && (
              <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-bold text-teal-700">
                {Math.round((checkedCount / checklists.length) * 100)}%
              </span>
            )}
          </div>

          {checklists.length > 0 && (
            <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all duration-300"
                style={{
                  width: `${(checkedCount / checklists.length) * 100}%`,
                }}
              />
            </div>
          )}
        </div>

        {/* Add Checklist Form */}
        <form
          onSubmit={handleAddChecklist}
          className="space-y-2 border-b border-slate-100 bg-slate-50/60 p-3.5"
        >
          <input
            ref={checklistInputRef}
            type="text"
            value={newItemName}
            onChange={(e) => setNewItemName(e.target.value)}
            placeholder="Tambah perlengkapan (cth: Panggangan BBQ, Kabel Roll, Obat P3K)"
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-4 focus:ring-emerald-500/10"
          />
          <div className="flex gap-2">
            <select
              aria-label="Tugaskan perlengkapan ke peserta"
              value={newItemAssignee}
              onChange={(e) => setNewItemAssignee(e.target.value)}
              className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-emerald-500 focus:outline-none focus:ring-4 focus:ring-emerald-500/10"
            >
              <option value="">Belum ditugaskan (opsional)</option>
              {participants.map((p) => (
                <option key={p.id} value={p.id}>
                  PIC: {p.name}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={addingChecklist || !newItemName.trim()}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-500 disabled:opacity-40"
            >
              {addingChecklist ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              Tambah
            </button>
          </div>
        </form>

        {/* Checklist Items Grouped by PIC */}
        {checklists.length === 0 ? (
          <div className="px-4 py-8 text-center">
            <p className="text-xs font-medium text-slate-400">
              Belum ada perlengkapan bersama di daftar.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {groupedChecklists.map((group) => {
              const groupDone = group.items.filter((i) => i.is_checked).length;
              const isAllDone = groupDone === group.items.length;

              return (
                <div key={group.key} className="p-3.5">
                  {/* PIC Group Header */}
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      {group.participant ? (
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[10px] font-extrabold ${getAvatarColor(group.participant.id)}`}
                        >
                          {getInitials(group.participant.name)}
                        </span>
                      ) : (
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-amber-200 bg-amber-50 text-amber-600">
                          <CircleHelp className="h-3.5 w-3.5" />
                        </span>
                      )}

                      <p className="truncate text-xs font-bold text-slate-800">
                        {group.participant
                          ? group.participant.name
                          : "Belum Ditugaskan"}
                      </p>

                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          isAllDone
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {groupDone}/{group.items.length} siap
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        focusAddForPic(group.participant?.id ?? "")
                      }
                      title={
                        group.participant
                          ? `Tambah barang untuk ${group.participant.name}`
                          : "Tambah barang belum ditugaskan"
                      }
                      className="inline-flex shrink-0 items-center gap-0.5 rounded-lg px-2 py-1 text-[11px] font-semibold text-emerald-700 transition hover:bg-emerald-50"
                    >
                      <Plus className="h-3 w-3" />
                      Barang
                    </button>
                  </div>

                  {/* Items under this PIC */}
                  <ul className="space-y-1.5 pl-1">
                    {group.items.map((item) => {
                      const isReassigning = reassigningId === item.id;

                      return (
                        <li
                          key={item.id}
                          className={`rounded-xl border px-3 py-2 transition ${
                            item.is_checked
                              ? "border-slate-100 bg-slate-50/70"
                              : "border-slate-200/80 bg-white"
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <button
                              type="button"
                              onClick={() => void handleToggleChecklist(item)}
                              aria-label={
                                item.is_checked
                                  ? `Batalkan centang ${item.item_name}`
                                  : `Centang ${item.item_name}`
                              }
                              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition ${
                                item.is_checked
                                  ? "border-emerald-600 bg-emerald-600 text-white"
                                  : "border-slate-300 bg-white text-transparent hover:border-emerald-500"
                              }`}
                            >
                              <Check className="h-3.5 w-3.5 stroke-[3]" />
                            </button>

                            <span
                              onClick={() => void handleToggleChecklist(item)}
                              className={`min-w-0 flex-1 cursor-pointer text-sm font-medium leading-snug ${
                                item.is_checked
                                  ? "text-slate-400 line-through"
                                  : "text-slate-800"
                              }`}
                            >
                              {item.item_name}
                            </span>

                            <div className="flex shrink-0 items-center gap-0.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setReassigningId(
                                    isReassigning ? null : item.id,
                                  )
                                }
                                title="Pindah PIC"
                                aria-label={`Pindah PIC untuk ${item.item_name}`}
                                className={`rounded-lg p-1.5 transition ${
                                  isReassigning
                                    ? "bg-teal-50 text-teal-700"
                                    : "text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                                }`}
                              >
                                <ArrowLeftRight className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={busyChecklistId === item.id}
                                onClick={() => void handleDeleteChecklist(item)}
                                aria-label={`Hapus ${item.item_name}`}
                                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          {isReassigning && (
                            <div className="mt-2 flex items-center gap-2 border-t border-slate-100 pt-2">
                              <span className="shrink-0 text-[11px] font-semibold text-slate-500">
                                Pindah ke:
                              </span>
                              <select
                                aria-label={`Penanggung jawab ${item.item_name}`}
                                autoFocus
                                value={item.assigned_to ?? ""}
                                onChange={(e) =>
                                  void handleReassignChecklist(
                                    item,
                                    e.target.value,
                                  )
                                }
                                className="min-w-0 flex-1 rounded-lg border border-teal-300 bg-teal-50/50 px-2 py-1 text-xs font-semibold text-slate-800 focus:border-emerald-500 focus:outline-none"
                              >
                                <option value="">Belum ditugaskan</option>
                                {participants.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
