import { defineStore } from "pinia";
import { ref, computed } from "vue";

import { payoutService } from "~/services/payout.service";
import { parseApiError } from "~/utils/api-error";

import type { Payout, ClaimablePayoutPayload, ReleasePayoutPayload } from "~/types/payout";

export const usePayoutStore = defineStore("payout", () => {
	const items = ref<Payout[]>([]);
	const item = ref<Payout | null>(null);

	const isLoading = ref(false);
	const isSaving = ref(false);

	const errorMessage = ref<string | null>(null);

	function updateLocalPayout(payout: Payout) {
		const index = items.value.findIndex((record) => record.id === payout.id);

		if (index !== -1) {
			items.value[index] = payout;
		}

		if (item.value?.id === payout.id) {
			item.value = payout;
		}
	}

	// GET authenticated student's payouts
	async function fetchMyPayouts(): Promise<Payout[] | null> {
		if (isLoading.value || isSaving.value) {
			return null;
		}

		isLoading.value = true;
		errorMessage.value = null;
		items.value = [];
		item.value = null;

		try {
			const response = await payoutService.me();

			items.value = response.data;

			return response.data;
		} catch (error: unknown) {
			const failure = parseApiError(error, "Failed to retrieve your payouts.");

			errorMessage.value = failure.message;
			items.value = [];

			return null;
		} finally {
			isLoading.value = false;
		}
	}

	// GET payout details
	// Admin/personnel only
	async function fetchPayout(id: string): Promise<Payout | null> {
		if (isLoading.value || isSaving.value) {
			return null;
		}

		isLoading.value = true;
		errorMessage.value = null;
		item.value = null;

		try {
			const response = await payoutService.show(id);

			item.value = response;

			return response;
		} catch (error: unknown) {
			const failure = parseApiError(error, "Failed to retrieve payout details.");

			errorMessage.value = failure.message;
			item.value = null;

			return null;
		} finally {
			isLoading.value = false;
		}
	}

	// POST open selected payouts for claiming
	async function openClaimablePayouts(payload: ClaimablePayoutPayload): Promise<Payout[] | null> {
		if (isSaving.value || isLoading.value) {
			return null;
		}

		errorMessage.value = null;

		const ids = [...new Set(payload.ids.map((id) => id.trim()).filter(Boolean))];

		if (ids.length === 0) {
			errorMessage.value = "Please select at least one payout.";

			return null;
		}

		isSaving.value = true;

		try {
			const response = await payoutService.claimable({
				ids,
			});

			for (const payout of response.data) {
				updateLocalPayout(payout);
			}

			return response.data;
		} catch (error: unknown) {
			const failure = parseApiError(error, "Failed to open selected payouts.");

			errorMessage.value = failure.message;

			return null;
		} finally {
			isSaving.value = false;
		}
	}

	// POST submit check proof and release payout
	// Authenticated student only
	async function releasePayout(id: string, payload: ReleasePayoutPayload): Promise<Payout | null> {
		if (isSaving.value || isLoading.value) {
			return null;
		}

		errorMessage.value = null;

		const checkNo = payload.checkNo.trim();

		if (!checkNo) {
			errorMessage.value = "Check number is required.";

			return null;
		}

		if (checkNo.length > 100) {
			errorMessage.value = "Check number must not exceed 100 characters.";

			return null;
		}

		if (payload.file && !["image/jpeg", "image/png"].includes(payload.file.type)) {
			errorMessage.value = "Please upload a JPEG or PNG check image.";

			return null;
		}

		const existingPayout = items.value.find((payout) => payout.id === id);

		if (
			existingPayout &&
			(existingPayout.status.toLowerCase() !== "pending" || !existingPayout.isClaimable)
		) {
			errorMessage.value = "This payout is not available for claiming.";

			return null;
		}

		isSaving.value = true;

		try {
			const response = await payoutService.release(id, {
				checkNo,
				file: payload.file,
			});

			updateLocalPayout(response);

			item.value = response;

			return response;
		} catch (error: unknown) {
			const failure = parseApiError(error, "Failed to submit payout check proof.");

			errorMessage.value = failure.message;

			return null;
		} finally {
			isSaving.value = false;
		}
	}

	// Computed payout statistics
	const totalPayouts = computed(() => items.value.length);

	const pendingPayouts = computed(() =>
		items.value.filter((payout) => payout.status.toLowerCase() === "pending"),
	);

	const claimablePayouts = computed(() =>
		items.value.filter((payout) => payout.status.toLowerCase() === "pending" && payout.isClaimable),
	);

	const releasedPayouts = computed(() =>
		items.value.filter((payout) => payout.status.toLowerCase() === "released"),
	);

	const totalAmount = computed(() =>
		items.value.reduce((sum, payout) => sum + Number(payout.amount), 0),
	);

	const totalReleasedAmount = computed(() =>
		releasedPayouts.value.reduce((sum, payout) => sum + Number(payout.amount), 0),
	);

	const totalClaimableAmount = computed(() =>
		claimablePayouts.value.reduce((sum, payout) => sum + Number(payout.amount), 0),
	);

	function reset() {
		if (isLoading.value || isSaving.value) {
			return;
		}

		items.value = [];
		item.value = null;
		errorMessage.value = null;
	}

	return {
		items,
		item,

		isLoading,
		isSaving,
		errorMessage,

		totalPayouts,
		pendingPayouts,
		claimablePayouts,
		releasedPayouts,

		totalAmount,
		totalReleasedAmount,
		totalClaimableAmount,

		fetchMyPayouts,
		fetchPayout,
		openClaimablePayouts,
		releasePayout,
		reset,
	};
});
