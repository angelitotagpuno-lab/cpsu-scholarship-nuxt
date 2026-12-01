<script setup lang="ts">
import type { ScholarshipOffering } from "~/types/scholarship-offering";
import { ref, computed } from "vue";

const props = defineProps<{
	data: ScholarshipOffering;
}>();

const store = useScholarshipOfferingStore();
const toast = useToast();

const emit = defineEmits<{ close: [boolean] }>();

const errorMessage = ref("");

const isArchived = computed(() => props.data.isArchived);

const isClosing = computed(() => props.data.isActive && !props.data.isArchived);

const actionLabel = computed(() => (isClosing.value ? "Close Offering" : "Archive Offering"));

const actionIcon = computed(() => (isClosing.value ? "i-lucide-lock" : "i-lucide-archive"));

const description = computed(() =>
	isClosing.value
		? "Students will no longer be able to submit applications. Existing applicants and scholarship records will be retained. This offering cannot be reopened."
		: "This offering will be archived and retained for historical records. Archived offerings are read-only.",
);

async function confirm() {
	if (store.isLoading || isArchived.value) return;

	errorMessage.value = "";

	const success = isClosing.value
		? await store.closeOffering(props.data.id)
		: await store.archiveOffering(props.data.id);

	if (!success) {
		errorMessage.value =
			store.errorMessage || `Failed to ${isClosing.value ? "close" : "archive"} offering`;

		return;
	}

	toast.add({
		title: "Success",
		description: isClosing.value
			? "Offering closed successfully."
			: "Offering archived successfully.",
		color: "success",
	});

	emit("close", true);
}
</script>

<template>
	<UModal :title="actionLabel">
		<template #body>
			<div class="space-y-6">
				<div
					class="rounded-lg p-4 ring-1"
					:class="
						isClosing
							? 'bg-amber-50 ring-amber-100 dark:bg-amber-950/30 dark:ring-amber-900'
							: 'bg-slate-50 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700'
					"
				>
					<div class="flex items-start gap-3">
						<div
							class="rounded-md p-2 text-white"
							:class="isClosing ? 'bg-amber-600' : 'bg-slate-600'"
						>
							<UIcon
								:name="actionIcon"
								class="size-5"
							/>
						</div>

						<div>
							<h3 class="text-base font-semibold">
								{{ actionLabel }}
							</h3>

							<p class="mt-1 text-sm text-slate-500">
								Are you sure you want to
								{{ isClosing ? "close" : "archive" }}
								the offering for
								<b>{{ data.schoolYear }}</b>?
							</p>

							<p class="mt-3 text-sm text-slate-600 dark:text-slate-300">
								{{ description }}
							</p>
						</div>
					</div>
				</div>

				<UAlert
					v-if="isClosing"
					color="warning"
					variant="soft"
					icon="i-lucide-triangle-alert"
					title="This action cannot be reversed"
					description="Closed offerings cannot be reopened. Eligibility suggestions can be generated after closing."
				/>

				<UAlert
					v-if="isArchived"
					color="neutral"
					variant="soft"
					icon="i-lucide-archive"
					title="Already Archived"
					description="This offering is read-only."
				/>

				<UAlert
					v-if="errorMessage"
					icon="i-lucide-circle-alert"
					color="error"
					variant="soft"
					title="Action failed"
					:description="errorMessage"
				/>

				<div class="flex justify-end gap-2 border-t pt-4">
					<UButton
						color="neutral"
						variant="soft"
						:disabled="store.isLoading"
						@click="emit('close', false)"
					>
						Cancel
					</UButton>

					<UButton
						v-if="!isArchived"
						:color="isClosing ? 'warning' : 'neutral'"
						:icon="actionIcon"
						:loading="store.isLoading"
						:disabled="store.isLoading"
						@click="confirm"
					>
						{{ actionLabel }}
					</UButton>
				</div>
			</div>
		</template>
	</UModal>
</template>
