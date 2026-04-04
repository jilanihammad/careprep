"use client";

import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";

export default function GlobalSettingsPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Global Settings</h1>

      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle>System Configuration</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Global settings management is coming soon. This area will allow Super Admins to
            configure system-wide parameters, feature flags, and cross-facility policies.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
