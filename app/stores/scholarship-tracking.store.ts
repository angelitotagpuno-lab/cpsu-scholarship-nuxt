import { defineStore } from "pinia";
import { ref } from "vue";
import type { FetchError } from "ofetch";

import { scholarshipTrackingService } from "~/services/scholarship-tracking.service";

import type {
	ScholarGrant,
	ScholarshipTracking,
	TrackingMeta,
	TrackingSummary,
	TrackingQuery,
	TrackingFilters,
	TrackingApiError,
	TrackingErrorDetail,
	CreateTrackingPayload,
	UpdateTrackingPayload,
} from "~/types/scholarship-tracking";

export const useScholarshipTrackingStore = defineStore("scholarship-tracking", () => {
	const records = ref<ScholarshipTracking[]>([]);

	const meta = ref<TrackingMeta>({
		total: 0,
		page: 1,
		perPage: 20,
		totalPages: 0,
		hasNext: false,
		hasPrev: false,
	});

	const summary = ref<TrackingSummary>({
		total: 0,
		billed: 0,
		payrolled: 0,
		released: 0,
		liquidated: 0,
		prArrived: 0,
		administrativeCost: "0.00",
	});

	const query = ref<TrackingQuery>({
		page: 1,
		perPage: 20,
		scholarGrant: "TES",
		isArchived: false,
		sort: "createdAt",
		order: "desc",
	});

	const isLoading = ref(false);
	const isSaving = ref(false);
	const isArchiving = ref(false);

	const errorMessage = ref("");
	const mutationError = ref("");
	const fieldErrors = ref<TrackingErrorDetail[]>([]);

	let requestId = 0;

	function parseError(error: unknown, fallback: string) {
		const err = error as FetchError<TrackingApiError>;

		const body = err.data?.error ?? err.response?._data?.error;

		return {
			message: body?.message || err.message || fallback,
			details: body?.details || [],
			status: err.statusCode ?? err.response?.status,
		};
	}

	function getSummaryFilters(): TrackingFilters {
		const { page, perPage, sort, order, ...filters } = query.value;

		return filters;
	}

	async function fetchTracking() {
		const currentRequest = ++requestId;

		isLoading.value = true;
		errorMessage.value = "";

		try {
			const [listResponse, summaryResponse] = await Promise.all([
				scholarshipTrackingService.index({
					...query.value,
				}),
				scholarshipTrackingService.summary(getSummaryFilters()),
			]);

			if (currentRequest !== requestId) return;

			records.value = listResponse.data;
			meta.value = listResponse.meta;
			summary.value = summaryResponse;
		} catch (error) {
			if (currentRequest !== requestId) return;

			errorMessage.value = parseError(error, "Failed to load scholarship tracking.").message;
		} finally {
			if (currentRequest === requestId) {
				isLoading.value = false;
			}
		}
	}

	async function setFilters(filters: Partial<TrackingQuery>) {
		query.value = {
			...query.value,
			...filters,
			page: 1,
		};

		await fetchTracking();
	}

	async function setGrant(grant: ScholarGrant) {
		query.value = {
			scholarGrant: grant,
			isArchived: false,
			page: 1,
			perPage: 20,
			sort: "createdAt",
			order: "desc",
		};

		await fetchTracking();
	}

	async function changePage(page: number) {
		query.value.page = page;
		await fetchTracking();
	}

	async function searchTracking(search: string) {
		await setFilters({
			search: search.trim() || undefined,
		});
	}

	async function resetFilters() {
		await setGrant(query.value.scholarGrant || "TES");
	}

	async function getTracking(id: string) {
		return scholarshipTrackingService.show(id);
	}

	function clearMutationErrors() {
		mutationError.value = "";
		fieldErrors.value = [];
	}

	async function addTracking(payload: CreateTrackingPayload) {
		if (isSaving.value) return false;

		isSaving.value = true;
		clearMutationErrors();

		try {
			await scholarshipTrackingService.create(payload);
			query.value.page = 1;
			await fetchTracking();

			return true;
		} catch (error) {
			const result = parseError(error, "Failed to create batch.");

			mutationError.value = result.message;
			fieldErrors.value = result.details;

			if (result.status === 409) {
				await fetchTracking();
			}

			return false;
		} finally {
			isSaving.value = false;
		}
	}

	async function updateTracking(id: string, payload: UpdateTrackingPayload) {
		if (isSaving.value) return false;

		isSaving.value = true;
		clearMutationErrors();

		try {
			await scholarshipTrackingService.update(id, payload);
			await fetchTracking();

			return true;
		} catch (error) {
			const result = parseError(error, "Failed to update batch.");

			mutationError.value = result.message;
			fieldErrors.value = result.details;

			if (result.status === 409) {
				await fetchTracking();
			}

			return false;
		} finally {
			isSaving.value = false;
		}
	}

	async function archiveTracking(id: string) {
		if (isArchiving.value) return false;

		isArchiving.value = true;
		clearMutationErrors();

		try {
			await scholarshipTrackingService.archive(id);

			if (records.value.length === 1 && (query.value.page || 1) > 1) {
				query.value.page = (query.value.page || 1) - 1;
			}

			await fetchTracking();

			return true;
		} catch (error) {
			const result = parseError(error, "Failed to archive batch.");

			mutationError.value = result.message;

			if (result.status === 409) {
				await fetchTracking();
			}

			return false;
		} finally {
			isArchiving.value = false;
		}
	}

	return {
		records,
		meta,
		summary,
		query,
		isLoading,
		isSaving,
		isArchiving,
		errorMessage,
		mutationError,
		fieldErrors,

		fetchTracking,
		setFilters,
		setGrant,
		changePage,
		searchTracking,
		resetFilters,
		getTracking,
		addTracking,
		updateTracking,
		archiveTracking,
		clearMutationErrors,
	};
});
