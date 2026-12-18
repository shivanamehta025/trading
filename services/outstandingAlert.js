const cron = require("node-cron");

function startOutstandingAlerts({
  getPool,
  sql,
  sendNotification,
}) {
  if (!getPool || !sql || !sendNotification) {
    throw new Error(
      "getPool, sql and sendNotification are required."
    );
  }

  async function runOutstandingAlerts() {
    const centralPool = await getPool();

    const companyResult = await centralPool
      .request()
      .execute("dbo.A_SP_GET_SALES_ALERT_DATABASES");

    const companies = companyResult.recordset || [];

    const today = new Date().toLocaleDateString("en-CA", {
      timeZone: "Asia/Kolkata",
    });

    console.log(
      `[Outstanding Alerts] Checking ${companies.length} databases`
    );

    for (const company of companies) {
      const databaseName = String(
        company.DatabaseName || ""
      ).trim();

      if (!databaseName) continue;

      try {
        const companyPool = await getPool(databaseName);

        const result = await companyPool
          .request()
          .input("DashboardDate", sql.Date, today)
          .execute("dbo.A_SP_GET_OUTSTANDING_ALERTS");

        const invoices = result.recordset || [];

        // Group invoices by salesperson.
        const grouped = new Map();

        for (const invoice of invoices) {
          const userId = String(
            invoice.SalespersonUserId || ""
          ).trim();

          if (!userId || Number(invoice.DueDays) <= 3) {
            continue;
          }

          if (!grouped.has(userId)) {
            grouped.set(userId, {
              name: invoice.SalespersonName || userId,
              invoices: [],
            });
          }

          grouped.get(userId).invoices.push(invoice);
        }

        for (const [userId, person] of grouped) {
          const formatAmount = (value) => {
            const amount = Number(value) || 0;
            const absolute = Math.abs(amount);

            if (absolute >= 10000000) {
              return `₹${(amount / 10000000).toFixed(2)} Cr`;
            }

            if (absolute >= 100000) {
              return `₹${(amount / 100000).toFixed(2)} Lac`;
            }

            return `₹${amount.toFixed(2)}`;
          };

          const details = person.invoices.map((invoice) => {
            const dueDate = invoice.DueDate
              ? new Date(invoice.DueDate).toLocaleDateString(
                  "en-IN",
                  { timeZone: "Asia/Kolkata" }
                )
              : "N/A";

            return (
              `Customer: ${invoice.CustomerName}\n` +
              `Invoice No: ${invoice.BillNo}\n` +
              `Outstanding: ${formatAmount(invoice.BillAmount)}\n` +
              `Due Date: ${dueDate}\n` +
              `Overdue By: ${invoice.DueDays} days`
            );
          });

          const totalDue = person.invoices.reduce(
            (sum, invoice) =>
              sum + (Number(invoice.BillAmount) || 0),
            0
          );

          const title = "Outstanding Payment Alert";

          const message =
            `Hello ${person.name},\n\n` +
            `You have ${person.invoices.length} invoice(s) ` +
            `overdue by more than 3 days.\n\n` +
            `Total outstanding: ${formatAmount(totalDue)}\n\n` +
            details.join("\n\n--------------------\n\n") +
            "\n\nPlease follow up with these customers.";

          try {
            // Save the in-app notification in the company database.
            // This reuses your existing notification procedure.
            await companyPool
              .request()
              .input("USERID", sql.NVarChar(100), userId)
              .input("TITLE", sql.NVarChar(200), title)
              .input("MESSAGE", sql.NVarChar(sql.MAX), message)
              .input(
                "REFERENCEID",
                sql.NVarChar(200),
                `OUTSTANDING_${today.replace(/-/g, "")}_${userId}`
              )
              .input(
                "DATABASENAME",
                sql.NVarChar(128),
                databaseName
              )
              .execute(
                "dbo.A_SP_SAVE_SALES_ALERT_NOTIFICATION"
              );

            // Device tokens are in the central database.
            const tokenResult = await centralPool
              .request()
              .input("userId", sql.VarChar, userId)
              .query(`
                SELECT DISTINCT DEVICETOKEN
                FROM dbo.APP_DEVICE_TOKEN
                WHERE USERID = @userId
                  AND DEVICETOKEN IS NOT NULL
                  AND LTRIM(RTRIM(DEVICETOKEN)) <> ''
              `);

            const tokens = [
              ...new Set(
                (tokenResult.recordset || [])
                  .map(row => row.DEVICETOKEN)
                  .filter(Boolean)
              ),
            ];

            for (const token of tokens) {
              await sendNotification(token, title, message);
            }

            console.log(
              `[Outstanding Alerts] Processed ${databaseName}/${userId}; ` +
              `invoices: ${person.invoices.length}; devices: ${tokens.length}`
            );
          } catch (error) {
            console.error(
              `[Outstanding Alerts] Failed for ${databaseName}/${userId}:`,
              error.message
            );
          }
        }
      } catch (error) {
        console.error(
          `[Outstanding Alerts] Database ${databaseName} failed:`,
          error.message
        );
      }
    }
  }

  // Daily at 9:00 AM IST.
  /* cron.schedule(
    "15 13 * * *",
    async () => {
      console.log(
        "[Outstanding Alerts] Job started:",
        new Date().toLocaleString("en-IN", {
          timeZone: "Asia/Kolkata",
        })
      );

      try {
        await runOutstandingAlerts();
        console.log("[Outstanding Alerts] Job completed.");
      } catch (error) {
        console.error(
          "[Outstanding Alerts] Job failed:",
          error
        );
      }
    },
    {
      timezone: "Asia/Kolkata",
    }
  );

  console.log(
    "[Outstanding Alerts] Scheduler registered for 9:00 AM IST."
  ); */

  return { runOutstandingAlerts };
}

module.exports = { startOutstandingAlerts };