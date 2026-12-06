<script setup lang="ts">
import { useScholarshipTrackingStore } from "~/stores/scholarship-tracking.store";

import type { ScholarshipTracking } from "~/types/scholarship-tracking";

const props = defineProps<{
	record: ScholarshipTracking;
}>();

const emit = defineEmits<{
	close: [boolean];
}>();

const store = useScholarshipTrackingStore();
const toast = useToast();

store.clearMutationErrors();

async function onArchive() {
	const success = await store.archiveTracking(props.record.id);

	if (!success) return;

	toast.add({
		title: "Batch archived",
		description: `Batch ${props.record.batchNumber} has been archived.`,
		color: "success",
	});

	emit("close", true);
}
</script>

<template>
	<UModal
		title="Archive Scholarship Batch"
		description="Confirm this action before proceeding."
		:dismissible="!store.isArchiving"
		:close="!store.isArchiving"
	>
		<template #body>
			<div class="space-y-4">
				<UAlert
					color="warning"
					variant="subtle"
					icon="i-lucide-archive"
					title="This record will become read-only."
					description="Archived batches cannot currently be restored or edited."
				/>

				<p class="text-sm">
					Are you sure you want to archive

					<strong>
						{{ record.scholarGrant }}
						Batch {{ record.batchNumber }}
					</strong>

					for academic year

					<strong>
						{{ record.academicYear }} </strong>?
				</p>

				<p class="text-sm text-muted">
					This will not change student applications, approvals, payouts, or individual liquidation
					records.
				</p>

				<UAlert
					v-if="store.mutationError"
					color="error"
					variant="subtle"
					:title="store.mutationError"
				/>

				<div class="flex justify-end gap-2">
					<UButton
						label="Cancel"
						color="neutral"
						variant="outline"
						:disabled="store.isArchiving"
						@click="emit('close', false)"
					/>

					<UButton
						label="Archive Batch"
						color="error"
						icon="i-lucide-archive"
						:loading="store.isArchiving"
						@click="onArchive"
					/>
				</div>
			</div>
		</template>
	</UModal>
</template>
