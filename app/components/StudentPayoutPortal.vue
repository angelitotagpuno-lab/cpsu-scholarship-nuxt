<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";

import { storeToRefs } from "pinia";
import { usePayoutStore } from "~/stores/payout.store";
import type { Payout } from "~/types/payout";

const toast = useToast();
const store = usePayoutStore();

const { items, isLoading, isSaving, errorMessage, totalAmount, claimablePayouts, releasedPayouts } =
	storeToRefs(store);

type PayoutFilter = "all" | "pending" | "claimable" | "released";

const activeFilter = ref<PayoutFilter>("all");

const filters: {
	label: string;
	value: PayoutFilter;
}[] = [
	{ label: "All Payouts", value: "all" },
	{ label: "Pending", value: "pending" },
	{ label: "Claimable", value: "claimable" },
	{ label: "Released", value: "released" },
];

const selectedId = ref("");
const checkNo = ref("");
const file = ref<File | null>(null);

const fileInput = ref<HTMLInputElement | null>(null);
const preview = ref<string | null>(null);

const showConfirm = ref(false);
const loadFailed = ref(false);
const hasLoaded = ref(false);

const submissionError = ref<string | null>(null);

function canClaim(payout: Payout) {
	return payout.status.toLowerCase() === "pending" && payout.isClaimable;
}

const filteredPayouts = computed(() => {
	switch (activeFilter.value) {
		case "pending":
			return items.value.filter(
				(payout) => payout.status.toLowerCase() === "pending" && !payout.isClaimable,
			);

		case "claimable":
			return claimablePayouts.value;

		case "released":
			return releasedPayouts.value;

		default:
			return items.value;
	}
});

const selectedPayout = computed(() => items.value.find((payout) => payout.id === selectedId.value));

const canSubmit = computed(
	() =>
		!!selectedPayout.value &&
		canClaim(selectedPayout.value) &&
		!!checkNo.value.trim() &&
		checkNo.value.trim().length <= 100 &&
		!!file.value &&
		!isSaving.value &&
		!isLoading.value,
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

	if (canClaim(payout)) {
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

	if (canClaim(payout)) {
		return "info" as const;
	}

	if (payout.status.toLowerCase() === "pending") {
		return "warning" as const;
	}

	return "neutral" as const;
}

function clearPreview() {
	if (preview.value) {
		URL.revokeObjectURL(preview.value);
		preview.value = null;
	}
}

function removeFile() {
	file.value = null;
	clearPreview();

	if (fileInput.value) {
		fileInput.value.value = "";
	}
}

function resetForm() {
	selectedId.value = "";
	checkNo.value = "";
	showConfirm.value = false;
	submissionError.value = null;

	removeFile();
}

function selectPayout(id: string) {
	if (isSaving.value || isLoading.value) return;

	const payout = claimablePayouts.value.find((record) => record.id === id);

	if (!payout) return;

	resetForm();

	selectedId.value = payout.id;
	checkNo.value = payout.checkNo ?? "";
}

function handleFile(event: Event) {
	const input = event.target as HTMLInputElement;
	const selected = input.files?.[0];

	if (!selected) return;

	if (!["image/jpeg", "image/png"].includes(selected.type)) {
		removeFile();

		toast.add({
			title: "Invalid image",
			description: "Select a JPEG or PNG image.",
			color: "error",
		});

		return;
	}

	clearPreview();

	file.value = selected;
	preview.value = URL.createObjectURL(selected);
	submissionError.value = null;
}

async function loadPayouts() {
	if (isLoading.value || isSaving.value) return;

	resetForm();

	loadFailed.value = false;
	hasLoaded.value = false;

	const response = await store.fetchMyPayouts();

	if (response === null) {
		loadFailed.value = true;
	} else {
		hasLoaded.value = true;
	}
}

function confirmSubmission() {
	if (!canSubmit.value) return;

	showConfirm.value = true;
}

async function submitPayout() {
	if (!canSubmit.value || !selectedPayout.value) {
		return;
	}

	const id = selectedPayout.value.id;

	showConfirm.value = false;
	submissionError.value = null;

	const response = await store.releasePayout(id, {
		checkNo: checkNo.value.trim(),
		file: file.value,
	});

	if (response) {
		toast.add({
			title: "Check proof submitted",
			description: "Your payout submission was accepted by the backend.",
			color: "success",
		});

		resetForm();
		await loadPayouts();

		return;
	}

	const message = errorMessage.value || "Unable to submit check proof.";

	// Refresh after failure to avoid submitting stale payout data.
	resetForm();
	await loadPayouts();

	submissionError.value = message;

	toast.add({
		title: "Submission failed",
		description: message,
		color: "error",
	});
}

onMounted(loadPayouts);
onUnmounted(clearPreview);
</script>

<template>
	<div class="mx-auto w-full min-w-0 max-w-5xl space-y-5 px-2 py-4 sm:px-6">
		<UCard>
			<div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
				<div class="flex items-start gap-3">
					<div class="shrink-0 rounded-xl bg-indigo-600 p-3 text-white">
						<UIcon
							name="i-lucide-wallet"
							class="size-6"
						/>
					</div>

					<div class="min-w-0">
						<h1 class="text-lg font-bold sm:text-xl">My Scholarship Payouts</h1>

						<p class="mt-1 text-sm text-slate-500">
							View your scholarship payouts and submit check proof.
						</p>
					</div>
				</div>

				<UButton
					color="neutral"
					variant="outline"
					icon="i-lucide-refresh-cw"
					:loading="isLoading"
					:disabled="isSaving"
					@click="loadPayouts"
				>
					Refresh
				</UButton>
			</div>
		</UCard>

		<UAlert
			color="info"
			variant="soft"
			icon="i-lucide-info"
			title="Your Scholarship Payout Records"
			description="Payouts are retrieved directly from your student account. The scholarship program is not yet included in the payout response."
		/>

		<UAlert
			v-if="submissionError"
			color="error"
			variant="soft"
			title="Submission unsuccessful"
			:description="submissionError"
		/>

		<div
			v-if="isLoading"
			class="grid gap-3 sm:grid-cols-3"
		>
			<USkeleton
				v-for="index in 3"
				:key="index"
				class="h-28 rounded-xl"
			/>
		</div>

		<UAlert
			v-else-if="loadFailed"
			color="error"
			variant="soft"
			icon="i-lucide-alert-circle"
			title="Unable to load payouts"
			:description="errorMessage || 'Please refresh and try again.'"
		/>

		<template v-else-if="hasLoaded">
			<div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
				<UCard>
					<p class="text-sm text-slate-500">Total Payouts</p>

					<p class="mt-2 text-2xl font-bold">
						{{ items.length }}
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

				<UCard>
					<p class="text-sm text-slate-500">Total Amount</p>

					<p class="mt-2 break-words text-xl font-bold">
						{{ formatAmount(totalAmount) }}
					</p>
				</UCard>
			</div>

			<UCard>
				<div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
					<h2 class="font-semibold">Payout Records</h2>

					<USelect
						v-model="activeFilter"
						:items="filters"
						class="w-full sm:w-48"
						:disabled="isSaving"
					/>
				</div>
			</UCard>

			<UCard v-if="!filteredPayouts.length">
				<div class="py-10 text-center">
					<UIcon
						name="i-lucide-inbox"
						class="mx-auto mb-3 size-10 text-slate-400"
					/>

					<h2 class="font-semibold">No Payout Records</h2>

					<p class="mt-2 text-sm text-slate-500">
						{{
							items.length
								? "No payouts match the selected filter."
								: "Your scholarship payout records will appear here when available."
						}}
					</p>
				</div>
			</UCard>

			<div
				v-else
				class="grid gap-4 md:grid-cols-2"
			>
				<UCard
					v-for="payout in filteredPayouts"
					:key="payout.id"
				>
					<div class="space-y-4">
						<div class="flex flex-wrap items-start justify-between gap-3">
							<div>
								<p class="text-sm text-slate-500">Semester {{ payout.semester }}</p>

								<p class="mt-1 text-2xl font-bold">
									{{ formatAmount(payout.amount) }}
								</p>
							</div>

							<UBadge
								:color="statusColor(payout)"
								variant="soft"
							>
								{{ statusLabel(payout) }}
							</UBadge>
						</div>

						<div class="space-y-3 border-t border-slate-200 pt-4 text-sm dark:border-slate-800">
							<div>
								<p class="text-slate-500">Scholarship Program</p>
								<p class="font-medium">Not specified by API</p>
							</div>

							<div>
								<p class="text-slate-500">Check Number</p>

								<p class="break-all font-medium">
									{{ payout.checkNo || "Not submitted" }}
								</p>
							</div>

							<div>
								<p class="text-slate-500">Claimable Since</p>

								<p class="font-medium">
									{{ formatDate(payout.claimableAt) }}
								</p>
							</div>

							<div>
								<p class="text-slate-500">Released Date</p>

								<p class="font-medium">
									{{ formatDate(payout.releasedAt) }}
								</p>
							</div>
						</div>

						<UButton
							v-if="canClaim(payout)"
							block
							icon="i-lucide-file-check"
							:disabled="isSaving"
							@click="selectPayout(payout.id)"
						>
							Submit Check Proof
						</UButton>

						<UAlert
							v-else-if="payout.status.toLowerCase() === 'pending'"
							color="warning"
							variant="soft"
							title="Awaiting Claiming"
							description="Wait for the scholarship office to open this payout."
						/>

						<UAlert
							v-else-if="payout.status.toLowerCase() === 'released'"
							color="success"
							variant="soft"
							icon="i-lucide-check-circle"
							title="Payout Released"
						/>
					</div>
				</UCard>
			</div>
		</template>

		<UModal
			:open="!!selectedPayout"
			title="Submit Check Proof"
			description="Enter your check number and upload an image of your check."
			@update:open="!$event && !isSaving && resetForm()"
		>
			<template #body>
				<div
					v-if="selectedPayout"
					class="space-y-5"
				>
					<div class="rounded-xl bg-slate-100 p-4 dark:bg-slate-800">
						<p class="text-sm text-slate-500">Semester {{ selectedPayout.semester }}</p>

						<p class="mt-1 text-xl font-bold">
							{{ formatAmount(selectedPayout.amount) }}
						</p>
					</div>

					<UFormField
						label="Check Number"
						required
					>
						<UInput
							v-model="checkNo"
							placeholder="Enter your check number"
							icon="i-lucide-hash"
							:maxlength="100"
							:disabled="isSaving"
							class="w-full"
						/>
					</UFormField>

					<UFormField
						label="Check Image"
						required
					>
						<input
							ref="fileInput"
							type="file"
							accept="image/jpeg,image/png"
							class="hidden"
							:disabled="isSaving"
							@change="handleFile"
						/>

						<div
							v-if="preview"
							class="space-y-3"
						>
							<img
								:src="preview"
								alt="Selected check image"
								class="max-h-64 w-full rounded-lg border object-contain"
							/>

							<p class="break-all text-xs text-slate-500">
								{{ file?.name }}
							</p>

							<UButton
								color="error"
								variant="soft"
								icon="i-lucide-trash-2"
								:disabled="isSaving"
								@click="removeFile"
							>
								Remove Image
							</UButton>
						</div>

						<button
							v-else
							type="button"
							class="w-full rounded-xl border-2 border-dashed border-slate-300 p-6 text-center hover:border-indigo-500 dark:border-slate-700"
							:disabled="isSaving"
							@click="fileInput?.click()"
						>
							<UIcon
								name="i-lucide-image-plus"
								class="mx-auto mb-2 size-8 text-slate-400"
							/>

							<p class="font-medium">Upload Check Image</p>

							<p class="mt-1 text-xs text-slate-500">JPEG or PNG</p>
						</button>
					</UFormField>

					<UAlert
						color="warning"
						variant="soft"
						title="Verify your information"
						description="Make sure the check number and uploaded image are correct before submitting."
					/>
				</div>
			</template>

			<template #footer>
				<div class="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
					<UButton
						color="neutral"
						variant="outline"
						:disabled="isSaving"
						@click="resetForm"
					>
						Cancel
					</UButton>

					<UButton
						icon="i-lucide-send"
						:disabled="!canSubmit"
						:loading="isSaving"
						@click="confirmSubmission"
					>
						Continue
					</UButton>
				</div>
			</template>
		</UModal>

		<UModal
			v-model:open="showConfirm"
			title="Confirm Payout Submission"
			description="Review your check information before submitting."
		>
			<template #body>
				<div class="space-y-3 text-sm">
					<p>
						Check Number:
						<strong>{{ checkNo }}</strong>
					</p>

					<p>
						Amount:
						<strong>
							{{ formatAmount(selectedPayout?.amount ?? 0) }}
						</strong>
					</p>

					<p class="break-all">
						Image:
						<strong>{{ file?.name }}</strong>
					</p>
				</div>
			</template>

			<template #footer>
				<div class="flex w-full justify-end gap-2">
					<UButton
						color="neutral"
						variant="outline"
						@click="showConfirm = false"
					>
						Back
					</UButton>

					<UButton
						color="success"
						:disabled="!canSubmit"
						:loading="isSaving"
						@click="submitPayout"
					>
						Confirm Submission
					</UButton>
				</div>
			</template>
		</UModal>
	</div>
</template>
