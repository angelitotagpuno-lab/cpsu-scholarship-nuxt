<script setup lang="ts">
import { computed, ref } from "vue";
import { payoutService } from "~/services/payout.service";
import { parseApiError } from "~/utils/api-error";
import type { Payout } from "~/types/payout";

defineProps<{
	program: "TES" | "TDP";
}>();

const toast = useToast();

const records = ref<Payout[]>([]);
const payoutId = ref("");
const selectedIds = ref<string[]>([]);

const isLoading = ref(false);
const isSaving = ref(false);
const showConfirm = ref(false);

const errorMessage = ref<string | null>(null);

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function canOpen(payout: Payout) {
	return payout.status.toLowerCase() === "pending" && !payout.isClaimable;
}

const pendingPayouts = computed(() => records.value.filter(canOpen));

const claimablePayouts = computed(() =>
	records.value.filter((payout) => payout.status.toLowerCase() === "pending" && payout.isClaimable),
);

const releasedPayouts = computed(() =>
	records.value.filter((payout) => payout.status.toLowerCase() === "released"),
);

const totalAmount = computed(() =>
	records.value.reduce((sum, payout) => sum + Number(payout.amount), 0),
);

const selectedPayouts = computed(() =>
	pendingPayouts.value.filter((payout) => selectedIds.value.includes(payout.id)),
);

const selectedAmount = computed(() =>
	selectedPayouts.value.reduce((sum, payout) => sum + Number(payout.amount), 0),
);

const allSelected = computed(
	() =>
		pendingPayouts.value.length > 0 &&
		pendingPayouts.value.every((payout) => selectedIds.value.includes(payout.id)),
);

function formatAmount(value: string | number) {
	const amount = Number(value);

	if (!Number.isFinite(amount)) return "Unavailable";

	return new Intl.NumberFormat("en-PH", {
		style: "currency",
		currency: "PHP",
	}).format(amount);
}

function formatDate(value: string | null) {
	if (!value) return "Not available";

	const date = new Date(value);

	if (Number.isNaN(date.getTime())) {
		return "Not available";
	}

	return date.toLocaleDateString("en-PH", {
		year: "numeric",
		month: "short",
		day: "numeric",
	});
}

function statusLabel(payout: Payout) {
	if (payout.status.toLowerCase() === "released") {
		return "Released";
	}

	if (payout.status.toLowerCase() === "pending" && payout.isClaimable) {
		return "Claimable";
	}

	if (payout.status.toLowerCase() === "pending") {
		return "Pending";
	}

	return payout.status;
}

function statusColor(payout: Payout) {
	if (payout.status.toLowerCase() === "released") {
		return "success" as const;
	}

	if (payout.status.toLowerCase() === "pending" && payout.isClaimable) {
		return "info" as const;
	}

	if (payout.status.toLowerCase() === "pending") {
		return "warning" as const;
	}

	return "neutral" as const;
}

function upsertPayout(payout: Payout) {
	const index = records.value.findIndex((record) => record.id === payout.id);

	if (index === -1) {
		records.value.push(payout);
	} else {
		records.value[index] = payout;
	}
}

async function lookupPayout() {
	if (isLoading.value || isSaving.value) return;

	const id = payoutId.value.trim();

	errorMessage.value = null;

	if (!uuidPattern.test(id)) {
		errorMessage.value = "Enter a valid payout UUID.";
		return;
	}

	isLoading.value = true;

	try {
		const response = await payoutService.show(id);

		upsertPayout(response);
		payoutId.value = "";
		selectedIds.value = [];

		toast.add({
			title: "Payout loaded",
			description: "The payout record was retrieved successfully.",
			color: "success",
		});
	} catch (error: unknown) {
		errorMessage.value = parseApiError(error, "Unable to retrieve payout.").message;
	} finally {
		isLoading.value = false;
	}
}

async function refreshRecords() {
	if (isLoading.value || isSaving.value || !records.value.length) {
		return;
	}

	isLoading.value = true;
	errorMessage.value = null;
	selectedIds.value = [];

	const ids = records.value.map((payout) => payout.id);

	// Do not retain potentially stale records after a failed refresh.
	records.value = [];

	try {
		const results = await Promise.allSettled(ids.map((id) => payoutService.show(id)));

		for (const result of results) {
			if (result.status === "fulfilled") {
				upsertPayout(result.value);
			} else {
				errorMessage.value = parseApiError(
					result.reason,
					"Some payout records could not be refreshed.",
				).message;
			}
		}
	} finally {
		isLoading.value = false;
	}
}

function toggleSelected(id: string, checked: boolean) {
	if (isLoading.value || isSaving.value) return;

	const payout = pendingPayouts.value.find((record) => record.id === id);

	if (!payout) return;

	if (checked) {
		selectedIds.value = [...new Set([...selectedIds.value, id])];
	} else {
		selectedIds.value = selectedIds.value.filter((value) => value !== id);
	}
}

function toggleAll(checked: boolean) {
	if (isLoading.value || isSaving.value) return;

	selectedIds.value = checked ? pendingPayouts.value.map((payout) => payout.id) : [];
}

function removeRecord(id: string) {
	if (isLoading.value || isSaving.value) return;

	records.value = records.value.filter((payout) => payout.id !== id);

	selectedIds.value = selectedIds.value.filter((value) => value !== id);
}

async function openSelectedPayouts() {
	if (isSaving.value || isLoading.value) return;

	const ids = selectedPayouts.value.map((payout) => payout.id);

	if (!ids.length) return;

	isSaving.value = true;
	errorMessage.value = null;
	showConfirm.value = false;

	let shouldRefresh = false;

	try {
		const response = await payoutService.claimable({ ids });

		for (const payout of response.data) {
			upsertPayout(payout);
		}

		selectedIds.value = [];
		shouldRefresh = true;

		toast.add({
			title: "Request successful",
			description: "The backend accepted the claimable payout request.",
			color: "success",
		});
	} catch (error: unknown) {
		const failure = parseApiError(error, "Failed to open selected payouts.");

		errorMessage.value = failure.message;

		toast.add({
			title: "Unable to open payouts",
			description: failure.message,
			color: "error",
		});

		// Refresh before allowing another mutation.
		shouldRefresh = true;
	} finally {
		isSaving.value = false;
	}

	if (shouldRefresh) {
		const previousError = errorMessage.value;

		await refreshRecords();

		if (previousError && !errorMessage.value) {
			errorMessage.value = previousError;
		}
	}
}

function escapeCsv(value: unknown) {
	let text = String(value ?? "");

	// Prevent spreadsheet formula injection.
	if (/^[\s]*[=+\-@]/.test(text)) {
		text = "'" + text;
	}

	return `"${text.replace(/"/g, '""')}"`;
}

function downloadCsv() {
	if (!records.value.length) return;

	const headers = [
		"Payout ID",
		"Application ID",
		"Program",
		"Semester",
		"Amount",
		"Status",
		"Check Number",
		"Claimable At",
		"Released At",
	];

	const rows = records.value.map((payout) => [
		payout.id,
		payout.applicationId,
		"Unclassified",
		payout.semester,
		payout.amount,
		statusLabel(payout),
		payout.checkNo,
		payout.claimableAt,
		payout.releasedAt,
	]);

	const csv = [headers, ...rows].map((row) => row.map(escapeCsv).join(",")).join("\r\n");

	const blob = new Blob(["\uFEFF", csv], {
		type: "text/csv;charset=utf-8;",
	});

	const url = URL.createObjectURL(blob);
	const link = document.createElement("a");

	link.href = url;
	link.download = "Loaded_Payout_Records.csv";

	document.body.appendChild(link);
	link.click();
	link.remove();

	URL.revokeObjectURL(url);
}
</script>

<template>
	<div class="h-full min-w-0 space-y-5 overflow-y-auto bg-slate-50 p-4 dark:bg-slate-950 sm:p-6">
		<UCard>
			<div class="flex flex-wrap items-center justify-between gap-4">
				<div class="flex items-center gap-3">
					<UDashboardSidebarCollapse />

					<div>
						<h1 class="text-xl font-bold">{{ program }} Liquidation</h1>

						<p class="text-sm text-slate-500">Manage scholarship payout records.</p>
					</div>
				</div>

				<UButton
					icon="i-lucide-refresh-cw"
					color="neutral"
					variant="outline"
					:loading="isLoading"
					:disabled="isSaving || !records.length"
					@click="refreshRecords"
				>
					Refresh
				</UButton>
			</div>
		</UCard>

		<UAlert
			color="warning"
			variant="soft"
			icon="i-lucide-info"
			title="Limited payout API"
			description="The backend currently supports individual payout lookup only. Loaded records are not verified as TES or TDP and do not represent the complete liquidation list."
		/>

		<div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
			<UCard>
				<p class="text-sm text-slate-500">Loaded Records</p>
				<p class="mt-2 text-2xl font-bold">
					{{ records.length }}
				</p>
			</UCard>

			<UCard>
				<p class="text-sm text-slate-500">Awaiting Opening</p>
				<p class="mt-2 text-2xl font-bold text-amber-500">
					{{ pendingPayouts.length }}
				</p>
			</UCard>

			<UCard>
				<p class="text-sm text-slate-500">Claimable</p>
				<p class="mt-2 text-2xl font-bold text-blue-500">
					{{ claimablePayouts.length }}
				</p>
			</UCard>

			<UCard>
				<p class="text-sm text-slate-500">Released</p>
				<p class="mt-2 text-2xl font-bold text-green-500">
					{{ releasedPayouts.length }}
				</p>
			</UCard>
		</div>

		<UCard>
			<div class="space-y-4">
				<div>
					<h2 class="font-semibold">Find Payout Record</h2>

					<p class="text-sm text-slate-500">
						Enter a known payout ID from the backend. Do not use an application or offering ID.
					</p>
				</div>

				<form
					class="flex flex-col gap-3 sm:flex-row"
					@submit.prevent="lookupPayout"
				>
					<UInput
						v-model="payoutId"
						placeholder="Enter payout UUID"
						icon="i-lucide-search"
						class="min-w-0 flex-1"
						:disabled="isLoading || isSaving"
					/>

					<UButton
						type="submit"
						icon="i-lucide-search"
						:loading="isLoading"
						:disabled="isSaving || !payoutId.trim()"
					>
						Find Payout
					</UButton>
				</form>

				<UAlert
					v-if="errorMessage"
					color="error"
					variant="soft"
					:title="errorMessage"
				/>
			</div>
		</UCard>

		<UCard>
			<div class="space-y-5">
				<div class="flex flex-wrap items-center justify-between gap-3">
					<div>
						<h2 class="font-semibold">Loaded Payout Records</h2>

						<p class="text-sm text-slate-500">
							Total loaded amount:
							{{ formatAmount(totalAmount) }}
						</p>
					</div>

					<UButton
						color="neutral"
						variant="outline"
						icon="i-lucide-download"
						:disabled="!records.length || isLoading || isSaving"
						@click="downloadCsv"
					>
						Export Loaded Records
					</UButton>
				</div>

				<div
					v-if="isLoading"
					class="flex items-center justify-center gap-2 py-10"
				>
					<UIcon
						name="i-lucide-loader-circle"
						class="size-5 animate-spin"
					/>
					Loading payout records...
				</div>

				<div
					v-else-if="!records.length"
					class="py-12 text-center"
				>
					<UIcon
						name="i-lucide-inbox"
						class="mx-auto mb-3 size-10 text-slate-400"
					/>

					<h3 class="font-semibold">No Records Loaded</h3>

					<p class="mt-2 text-sm text-slate-500">Search for a payout ID to retrieve a record.</p>
				</div>

				<template v-else>
					<div class="flex flex-wrap items-center justify-between gap-3">
						<UCheckbox
							:model-value="allSelected"
							label="Select all eligible payouts"
							:disabled="isSaving || !pendingPayouts.length"
							@update:model-value="toggleAll($event === true)"
						/>

						<UButton
							color="success"
							icon="i-lucide-unlock"
							:disabled="!selectedPayouts.length || isSaving"
							:loading="isSaving"
							@click="showConfirm = true"
						>
							Open Selected ({{ selectedPayouts.length }})
						</UButton>
					</div>

					<div class="overflow-x-auto">
						<table class="w-full min-w-[900px] text-left text-sm">
							<thead class="bg-slate-100 dark:bg-slate-800">
								<tr>
									<th class="p-3">Select</th>
									<th class="p-3">Payout ID</th>
									<th class="p-3">Semester</th>
									<th class="p-3">Amount</th>
									<th class="p-3">Status</th>
									<th class="p-3">Check No.</th>
									<th class="p-3">Released At</th>
									<th class="p-3">Actions</th>
								</tr>
							</thead>

							<tbody>
								<tr
									v-for="payout in records"
									:key="payout.id"
									class="border-b border-slate-200 dark:border-slate-800"
								>
									<td class="p-3">
										<UCheckbox
											:model-value="selectedIds.includes(payout.id)"
											:disabled="!canOpen(payout) || isSaving"
											@update:model-value="toggleSelected(payout.id, $event === true)"
										/>
									</td>

									<td class="p-3">
										<p class="max-w-44 break-all font-mono text-xs">
											{{ payout.id }}
										</p>
									</td>

									<td class="p-3">{{ payout.semester }}</td>

									<td class="whitespace-nowrap p-3 font-medium">
										{{ formatAmount(payout.amount) }}
									</td>

									<td class="p-3">
										<UBadge
											:color="statusColor(payout)"
											variant="soft"
										>
											{{ statusLabel(payout) }}
										</UBadge>
									</td>

									<td class="p-3">
										{{ payout.checkNo || "Not submitted" }}
									</td>

									<td class="p-3">
										{{ formatDate(payout.releasedAt) }}
									</td>

									<td class="p-3">
										<UButton
											color="neutral"
											variant="ghost"
											icon="i-lucide-x"
											size="xs"
											:disabled="isSaving"
											@click="removeRecord(payout.id)"
										>
											Remove from view
										</UButton>
									</td>
								</tr>
							</tbody>
						</table>
					</div>
				</template>
			</div>
		</UCard>

		<UModal
			v-model:open="showConfirm"
			title="Open Selected Payouts"
			description="Confirm opening these payouts for student claiming."
		>
			<template #body>
				<div class="space-y-3">
					<p>
						Selected payouts:
						<strong>{{ selectedPayouts.length }}</strong>
					</p>

					<p>
						Total amount:
						<strong>{{ formatAmount(selectedAmount) }}</strong>
					</p>

					<UAlert
						color="warning"
						variant="soft"
						title="Verify the selected records"
						description="Confirm these are the correct payout IDs before opening them for claiming."
					/>
				</div>
			</template>

			<template #footer>
				<div class="flex w-full justify-end gap-2">
					<UButton
						color="neutral"
						variant="outline"
						@click="showConfirm = false"
					>
						Cancel
					</UButton>

					<UButton
						color="success"
						:loading="isSaving"
						:disabled="!selectedPayouts.length"
						@click="openSelectedPayouts"
					>
						Confirm
					</UButton>
				</div>
			</template>
		</UModal>
	</div>
</template>
