import type {
	Payout,
	PayoutListResponse,
	ClaimablePayoutPayload,
	ReleasePayoutPayload,
} from "~/types/payout";

const api = () => {
	const config = useRuntimeConfig();

	return {
		baseURL: config.public.baseUrl as string,
		credentials: "include" as const,
	};
};

// GET student payouts
// Authenticated student only
function me(): Promise<PayoutListResponse> {
	return $fetch("/api/v1/payouts/me", {
		...api(),
		method: "GET",
	});
}

// GET payout by ID
// Admin/personnel only
function show(id: string): Promise<Payout> {
	return $fetch(`/api/v1/payouts/${id}`, {
		...api(),
		method: "GET",
	});
}

// POST open selected pending payouts
function claimable(body: ClaimablePayoutPayload): Promise<PayoutListResponse> {
	return $fetch("/api/v1/payouts/claimable", {
		...api(),
		method: "POST",
		body,
		retry: 0,
	});
}

// POST student check proof and release
function release(id: string, payload: ReleasePayoutPayload): Promise<Payout> {
	const formData = new FormData();

	formData.append("checkNo", payload.checkNo.trim());

	if (payload.file) {
		formData.append("file", payload.file);
	}

	return $fetch(`/api/v1/payouts/${id}/release`, {
		...api(),
		method: "POST",
		body: formData,
		retry: 0,
	});
}

export const payoutService = {
	me,
	show,
	claimable,
	release,
};
