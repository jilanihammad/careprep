"use client";

import { Card, CardHeader, CardTitle, CardContent, CardFooter } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export default function BillingPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Billing</h1>

      <Card className="max-w-lg">
        <CardHeader>
          <CardTitle>Current Plan</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-3">
            <span className="text-lg font-semibold text-gray-900 dark:text-gray-100">
              Professional
            </span>
            <Badge variant="success">Active</Badge>
          </div>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Unlimited users, question bank management, analytics dashboard, priority support.
          </p>
          <div className="rounded-md bg-gray-50 p-4 dark:bg-gray-800">
            <p className="text-sm text-gray-600 dark:text-gray-300">
              <span className="font-medium">Next billing date:</span> --
            </p>
            <p className="text-sm text-gray-600 dark:text-gray-300">
              <span className="font-medium">Amount:</span> --
            </p>
          </div>
        </CardContent>
        <CardFooter>
          <Button
            variant="outline"
            onClick={() => {
              // Stripe Customer Portal placeholder
              window.open("https://billing.stripe.com/p/login/placeholder", "_blank");
            }}
          >
            Manage Subscription
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
