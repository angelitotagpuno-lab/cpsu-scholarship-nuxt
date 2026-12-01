import { defineStore } from "pinia";
import { ref } from "vue";
import { scholarshipOfferingService } from "~/services/scholarship-offering.service";

import type {
	ScholarshipOffering,
	CreateScholarshipOfferingPayload,
	UpdateScholarshipOfferingPayload,
	ScholarshipOfferingQuery,
	ScholarshipOfferingMeta,
} from "~/types/scholarship-offering";

export const useScholarshipOfferingStore = defineStore("scholarship-offering", () => {
	const offerings = ref<ScholarshipOffering[]>([]);
	const offering = ref<ScholarshipOffering | null>(null);

	const isLoading = ref(false);
	const errorMessage = ref<string | null>(null);
	const meta = ref<ScholarshipOfferingMeta | null>(null);

	let cacheVersion = 0;

	function handleError(e: unknown, fallback: string) {
		console.error(fallback, e);

		const err = e as {
			data?: {
				message?: string;
				error?: string;
			};
			message?: string;
		};

		errorMessage.value = err.data?.message || err.data?.error || err.message || fallback;
	}

	/* =========================
		   UPDATE LOCAL CACHE
		========================= */

	function updateCache(data: ScholarshipOffering) {
		offering.value = data;

		const index = offerings.value.findIndex((item) => item.id === data.id);

		if (index !== -1) {
			offerings.value[index] = data;
		} else {
			offerings.value.unshift(data);
		}
	}

	/* =========================
		   GET PAGINATED OFFERINGS
		========================= */

	async function getOfferings(query: ScholarshipOfferingQuery = {}): Promise<boolean> {
		const version = cacheVersion;

		isLoading.value = true;
		errorMessage.value = null;

		try {
			const res = await scholarshipOfferingService.index(query);

			if (version !== cacheVersion) return false;

			offerings.value = res.data;
			meta.value = res.meta;

			return true;
		} catch (e) {
			if (version === cacheVersion) {
				handleError(e, "Failed to fetch offerings");
			}

			return false;
		} finally {
			if (version === cacheVersion) {
				isLoading.value = false;
			}
		}
	}

	/* =========================
		   GET ALL OFFERING PAGES
		========================= */

	async function getAllOfferings(query: ScholarshipOfferingQuery = {}): Promise<boolean> {
		const version = cacheVersion;

		isLoading.value = true;
		errorMessage.value = null;

		try {
			const records = new Map<string, ScholarshipOffering>();

			let page = 1;
			let hasNext = true;
			let lastMeta: ScholarshipOfferingMeta | null = null;

			while (hasNext) {
				const res = await scholarshipOfferingService.index({
					...query,
					page,
					perPage: query.perPage ?? 100,
				});

				if (version !== cacheVersion) return false;

				for (const item of res.data) {
					records.set(item.id, item);
				}

				lastMeta = res.meta;
				hasNext = res.meta.hasNext;

				if (hasNext && res.data.length === 0) {
					throw new Error("Invalid offering pagination response");
				}

				page++;
			}

			offerings.value = Array.from(records.values());
			meta.value = lastMeta;

			if (offering.value) {
				offering.value = records.get(offering.value.id) ?? null;
			}

			return true;
		} catch (e) {
			if (version === cacheVersion) {
				handleError(e, "Failed to fetch all offerings");
			}

			return false;
		} finally {
			if (version === cacheVersion) {
				isLoading.value = false;
			}
		}
	}

	/* =========================
		   GET SINGLE OFFERING
		========================= */

	async function getOffering(id: string): Promise<ScholarshipOffering | null> {
		const version = cacheVersion;

		isLoading.value = true;
		errorMessage.value = null;
		offering.value = null;

		try {
			const res = await scholarshipOfferingService.show(id);

			if (version !== cacheVersion) return null;

			offering.value = res;

			return res;
		} catch (e) {
			if (version === cacheVersion) {
				handleError(e, "Failed to fetch offering");
			}

			return null;
		} finally {
			if (version === cacheVersion) {
				isLoading.value = false;
			}
		}
	}

	/* =========================
		   CREATE OFFERING
		========================= */

	async function addOffering(body: CreateScholarshipOfferingPayload): Promise<boolean> {
		const version = cacheVersion;

		isLoading.value = true;
		errorMessage.value = null;

		try {
			const res = await scholarshipOfferingService.store(body);

			if (version !== cacheVersion) return false;

			updateCache(res);

			return true;
		} catch (e) {
			if (version === cacheVersion) {
				handleError(e, "Failed to create offering");
			}

			return false;
		} finally {
			if (version === cacheVersion) {
				isLoading.value = false;
			}
		}
	}

	/* =========================
		   UPDATE OFFERING
		========================= */

	async function editOffering(
		id: string,
		body: UpdateScholarshipOfferingPayload,
	): Promise<boolean> {
		const version = cacheVersion;

		isLoading.value = true;
		errorMessage.value = null;

		try {
			const res = await scholarshipOfferingService.update(id, body);

			if (version !== cacheVersion) return false;

			updateCache(res);

			return true;
		} catch (e) {
			if (version === cacheVersion) {
				handleError(e, "Failed to update offering");
			}

			return false;
		} finally {
			if (version === cacheVersion) {
				isLoading.value = false;
			}
		}
	}

	/* =========================
		   CLOSE OFFERING
		========================= */

	async function closeOffering(id: string): Promise<boolean> {
		return editOffering(id, {
			isActive: false,
			isArchived: false,
		});
	}

	/* =========================
		   ARCHIVE OFFERING
		========================= */

	async function archiveOffering(id: string): Promise<boolean> {
		return editOffering(id, {
			isActive: false,
			isArchived: true,
		});
	}

	/* =========================
		   DELETE OFFERING
		   Legacy method
		========================= */

	async function deleteOffering(id: string): Promise<boolean> {
		const version = cacheVersion;

		isLoading.value = true;
		errorMessage.value = null;

		try {
			await scholarshipOfferingService.destroy(id);

			if (version !== cacheVersion) return false;

			offerings.value = offerings.value.filter((item) => item.id !== id);

			if (offering.value?.id === id) {
				offering.value = null;
			}

			return true;
		} catch (e) {
			if (version === cacheVersion) {
				handleError(e, "Failed to delete offering");
			}

			return false;
		} finally {
			if (version === cacheVersion) {
				isLoading.value = false;
			}
		}
	}

	/* =========================
		   CLEAR AUTHENTICATED CACHE
		========================= */

	function clearCache() {
		cacheVersion++;

		offerings.value = [];
		offering.value = null;
		meta.value = null;
		errorMessage.value = null;
		isLoading.value = false;
	}

	return {
		offerings,
		offering,
		isLoading,
		errorMessage,
		meta,

		getOfferings,
		getAllOfferings,
		getOffering,
		addOffering,
		editOffering,
		closeOffering,
		archiveOffering,
		deleteOffering,
		clearCache,
	};
});
