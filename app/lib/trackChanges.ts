export interface TrackChange {
  id: number;
  submission_id: number;
  original_track: string;
  original_sub_track: string;
  proposed_track: string;
  proposed_sub_track: string;
  reason: string;
  status: "pending" | "approved" | "rejected";
  decided_at: string | null;
  email_status: "pending" | "sent" | null;
}

export const trackChangeStatus = {
  pending: "Pending master review",
  approved: "Approved",
  rejected: "Rejected",
} satisfies Record<TrackChange["status"], string>;

