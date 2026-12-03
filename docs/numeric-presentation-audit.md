# Numeric presentation audit

Scope: static review of TSX/CSS in src/features, src/pages, src/shared/ui and src/styles. src/components does not exist.

Implementation: shared StatCard uses neutral bold tabular values, smaller muted units, a semantic label dot and consistent card height. Tables use tabular numerals; report values and tray costs are neutral. API calls, calculations and data sources are unchanged.

Existing workspace changes were preserved. No browser visual verification was performed.

## Reviewed UI files by module

## Files changed for this task

| Module | Files (relative to src/) |
| --- | --- |
| Shared presentation | shared/ui/StatCard.tsx, styles/design-system.css, App.css |
| Dashboard | features/dashboard/components/QuickSummaryStats.tsx, features/dashboard/components/EnvironmentMetricCard.tsx |
| Orders | pages/orders/OrderManagementPage.tsx |
| Rooms / trays | features/rooms/pages/RoomListPage.tsx; numeric cost and invoice rules in App.css |
| IoT | pages/devices/components/DeviceControlPanel.tsx |
| Cultivation | features/cultivation/pages/CultivationManagementPage.tsx |
| Harvest | features/harvest/pages/HarvestManagementPage.tsx, features/harvest-requests/pages/HarvestRequestManagementPage.tsx |
| Reports | pages/reports/components/KpiVarianceCard.tsx, pages/reports/components/VarietyPerformanceTable.tsx |
| Alerts | features/alert-center/components/AlertsPanel.tsx, features/alert-center/components/NotificationsPanel.tsx |
| Camera | pages/camera/CameraOverviewPage.tsx |
| Users | pages/users/UserManagementPage.tsx |
| Style guide | pages/dev/StyleGuidePage.tsx |

Inventory, complaints and package pages inherit shared typography; their source files needed no direct changes. Disease management has no KPI strip and uses the shared table typography.

Validation: npm run typecheck, npm run lint and npm run build all passed after the final source edits.

## Full static audit inventory

### src/features/alert-center

- `src/features/alert-center/alert-center-industrial.css`
- `src/features/alert-center/components/AlertsPanel.tsx`
- `src/features/alert-center/components/NotificationsPanel.tsx`
- `src/features/alert-center/pages/AlertCenterPage.tsx`

### src/features/alerts

- `src/features/alerts/components/alert-status.config.tsx`
- `src/features/alerts/components/AlertItemRow.tsx`

### src/features/auth

- `src/features/auth/components/AuthShell.tsx`
- `src/features/auth/components/LoginForm.tsx`
- `src/features/auth/components/OtpField.tsx`
- `src/features/auth/components/PasswordStrength.tsx`
- `src/features/auth/pages/ChangePasswordPage.tsx`
- `src/features/auth/pages/ForgotPasswordPage.tsx`
- `src/features/auth/pages/LoginPage.tsx`
- `src/features/auth/styles/auth.css`

### src/features/cameras

- `src/features/cameras/components/automatic-captures.css`
- `src/features/cameras/components/AutomaticCaptures.tsx`
- `src/features/cameras/components/CameraAdministration.tsx`
- `src/features/cameras/components/CameraStreamModal.tsx`

### src/features/complaints

- `src/features/complaints/ComplaintsPage.tsx`
- `src/features/complaints/components/ComplaintDetailDrawer.tsx`
- `src/features/complaints/components/ComplaintStatusBadge.tsx`

### src/features/cultivation

- `src/features/cultivation/components/CultivationBatchCard.tsx`
- `src/features/cultivation/components/CultivationGalleryModal.tsx`
- `src/features/cultivation/components/GrowthSnapshotThumbnail.tsx`
- `src/features/cultivation/components/GrowthStageMilestones.tsx`
- `src/features/cultivation/pages/CultivationManagementPage.tsx`

### src/features/dashboard

- `src/features/dashboard/components/EnvironmentChart.tsx`
- `src/features/dashboard/components/EnvironmentMetricCard.tsx`
- `src/features/dashboard/components/QuickSummaryStats.tsx`
- `src/features/dashboard/components/RecentAlertsTable.tsx`
- `src/features/dashboard/dashboard.css`
- `src/features/dashboard/pages/DashboardPage.tsx`

### src/features/disease-management

- `src/features/disease-management/components/ConsultationPanel.tsx`
- `src/features/disease-management/components/IssueDetailDrawer.tsx`
- `src/features/disease-management/components/IssueShared.tsx`
- `src/features/disease-management/pages/IssueManagementPage.tsx`

### src/features/farm

- `src/features/farm/components/SpawnInspectionList.tsx`

### src/features/harvest

- `src/features/harvest/components/HarvestDetailDrawer.tsx`
- `src/features/harvest/pages/HarvestManagementPage.tsx`

### src/features/harvest-requests

- `src/features/harvest-requests/pages/HarvestRequestManagementPage.tsx`

### src/features/notifications

- `src/features/notifications/components/NotificationBell.tsx`
- `src/features/notifications/notifications-industrial.css`

### src/features/orders

- `src/features/orders/components/LegacySessionRedirect.tsx`
- `src/features/orders/components/OrderAssignedTrays.tsx`
- `src/features/orders/components/OrderAuditTabs.tsx`
- `src/features/orders/components/OrderCultivationPanels.tsx`

### src/features/rooms

- `src/features/rooms/components/RackView.tsx`
- `src/features/rooms/components/RentalCostSection.tsx`
- `src/features/rooms/components/RentalLifecycleSection.tsx`
- `src/features/rooms/components/TrayAdminActions.tsx`
- `src/features/rooms/components/TrayAttentionBanner.tsx`
- `src/features/rooms/components/TrayClosureReasonModal.tsx`
- `src/features/rooms/components/TrayDetailDrawer.tsx`
- `src/features/rooms/components/TrayInfoCard.tsx`
- `src/features/rooms/components/TrayInvoiceModal.tsx`
- `src/features/rooms/components/TrayQrPanel.tsx`
- `src/features/rooms/components/TrayStaffActionWorkflow.tsx`
- `src/features/rooms/components/TrayStatusLegend.tsx`
- `src/features/rooms/components/TrayStatusTag.tsx`
- `src/features/rooms/pages/RoomListPage.tsx`
- `src/features/rooms/rooms-industrial.css`

### src/features/sessions

- `src/features/sessions/components/DailyInspectionList.tsx`
- `src/features/sessions/components/GalleryPhotoGrid.tsx`
- `src/features/sessions/components/SessionDetailDrawer.tsx`
- `src/features/sessions/components/SessionDeviceCycleTable.tsx`
- `src/features/sessions/components/SessionGalleryModal.tsx`
- `src/features/sessions/components/SessionGrowthStatus.tsx`
- `src/features/sessions/components/SessionIoTHistoryTab.tsx`
- `src/features/sessions/components/SessionMappedFloorList.tsx`
- `src/features/sessions/components/SessionProgressHistory.tsx`
- `src/features/sessions/components/SessionSensorChart.tsx`
- `src/features/sessions/components/SessionStatusTag.tsx`
- `src/features/sessions/sessions-industrial.css`

### src/features/users

- `src/features/users/components/ChangeUserRole.tsx`

### src/pages/camera

- `src/pages/camera/CameraOverviewPage.tsx`

### src/pages/dev

- `src/pages/dev/StyleGuidePage.tsx`

### src/pages/devices

- `src/pages/devices/components/AutoControlDetailModal.tsx`
- `src/pages/devices/components/DeviceControlPanel.tsx`
- `src/pages/devices/components/SensorHistoryPanel.tsx`
- `src/pages/devices/device-industrial.css`
- `src/pages/devices/DeviceManagementPage.tsx`

### src/pages/errors

- `src/pages/errors/UnauthorizedPage.tsx`

### src/pages/inventory

- `src/pages/inventory/components/InventoryExportsTab.tsx`
- `src/pages/inventory/components/InventoryFormModal.tsx`
- `src/pages/inventory/components/InventoryMushroomCell.tsx`
- `src/pages/inventory/components/InventoryStockTab.tsx`
- `src/pages/inventory/SpawnInventoryPage.tsx`

### src/pages/orders

- `src/pages/orders/OrderManagementPage.tsx`

### src/pages/packages

- `src/pages/packages/components/FallbackThumbnail.tsx`
- `src/pages/packages/components/MushroomVarietyCatalog.tsx`
- `src/pages/packages/components/MushroomVarietyFormModal.tsx`
- `src/pages/packages/components/PackageCard.tsx`
- `src/pages/packages/components/PackageComparisonTable.tsx`
- `src/pages/packages/components/PackageFormModal.tsx`
- `src/pages/packages/components/RentalPackageCatalog.tsx`
- `src/pages/packages/components/RentalPackageFormModal.tsx`
- `src/pages/packages/PackageManagementPage.tsx`

### src/pages/reports

- `src/pages/reports/components/ComparativeRevenueChart.tsx`
- `src/pages/reports/components/ExportReportModal.tsx`
- `src/pages/reports/components/KpiVarianceCard.tsx`
- `src/pages/reports/components/ReportsErrorBoundary.tsx`
- `src/pages/reports/components/SpeciesRevenueDonut.tsx`
- `src/pages/reports/components/VarietyPerformanceTable.tsx`
- `src/pages/reports/reports-layout.css`
- `src/pages/reports/ReportsAnalyticsPage.tsx`

### src/pages/settings

- `src/pages/settings/components/ThresholdProfileTab.tsx`
- `src/pages/settings/SettingsPage.tsx`

### src/pages/users

- `src/pages/users/components/SendResetOtpModal.tsx`
- `src/pages/users/components/UserDetailDrawer.tsx`
- `src/pages/users/UserManagementPage.tsx`

### src/shared/ui/shared

- `src/shared/ui/ActionButton.tsx`
- `src/shared/ui/AppErrorBoundary.tsx`
- `src/shared/ui/charts/ChartPrimitives.tsx`
- `src/shared/ui/ConfirmActionButton.tsx`
- `src/shared/ui/conversation-thread.css`
- `src/shared/ui/ConversationThread.tsx`
- `src/shared/ui/DataTable.tsx`
- `src/shared/ui/EmptyState.tsx`
- `src/shared/ui/FallbackThumbnail.tsx`
- `src/shared/ui/LoadErrorAlert.tsx`
- `src/shared/ui/PageHeader.tsx`
- `src/shared/ui/QueryFeedback.tsx`
- `src/shared/ui/StatCard.tsx`
- `src/shared/ui/StatGrid.tsx`
- `src/shared/ui/StatusBadge.tsx`
- `src/shared/ui/TrayCodeText.tsx`
- `src/shared/ui/UserAvatar.tsx`

### src/styles/shared

- `src/styles/catalog-industrial.css`
- `src/styles/design-system.css`
- `src/styles/media-industrial.css`
- `src/styles/reports-users-industrial.css`
