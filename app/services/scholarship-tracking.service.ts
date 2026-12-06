import type {
	ScholarshipTracking,
	TrackingQuery,
	TrackingFilters,
	TrackingListResponse,
	TrackingSummary,
	CreateTrackingPayload,
	UpdateTrackingPayload,
} from "~/types/scholarship-tracking";

function getBaseUrl() {
	const config = useRuntimeConfig();

	const base = String(config.public.baseUrl || "").replace(/\/+$/, "");

	return base.endsWith("/api/v1") ? base : `${base}/api/v1`;
}

function cleanQuery(query: object) {
	return Object.fromEntries(
		Object.entries(query).filter(
			([, value]) => value !== undefined && value !== null && value !== "",
		),
	);
}

export const scholarshipTrackingService = {
	index(query: TrackingQuery = {}) {
		return $fetch<TrackingListResponse>(`${getBaseUrl()}/scholarship-tracking`, {
			method: "GET",
			credentials: "include",
			query: cleanQuery(query),
		});
	},

	summary(filters: TrackingFilters = {}) {
		return $fetch<TrackingSummary>(`${getBaseUrl()}/scholarship-tracking/summary`, {
			method: "GET",
			credentials: "include",
			query: cleanQuery(filters),
		});
	},

	show(id: string) {
		return $fetch<ScholarshipTracking>(`${getBaseUrl()}/scholarship-tracking/${id}`, {
			method: "GET",
			credentials: "include",
		});
	},

	create(payload: CreateTrackingPayload) {
		return $fetch<ScholarshipTracking>(`${getBaseUrl()}/scholarship-tracking`, {
			method: "POST",
			credentials: "include",
			body: payload,
			retry: 0,
		});
	},

	update(id: string, payload: UpdateTrackingPayload) {
		return $fetch<ScholarshipTracking>(`${getBaseUrl()}/scholarship-tracking/${id}`, {
			method: "PATCH",
			credentials: "include",
			body: payload,
			retry: 0,
		});
	},

	archive(id: string) {
		// eslint-disable-next-line @typescript-eslint/no-invalid-void-type
		return $fetch<void>(`${getBaseUrl()}/scholarship-tracking/${id}`, {
			method: "DELETE",
			credentials: "include",
			retry: 0,
		});
	},
};
