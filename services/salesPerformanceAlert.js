
const cron = require("node-cron");

function startSalesPerformanceAlerts({
  getPool,
  sql,
  sendNotification,
}) {
  if (!getPool || !sql || !sendNotification) {
    throw new Error(
      "getPool, sql and sendNotification are required."
    );
  }

  async function runSalesPerformanceAlerts() {
    // Use the central database: Cmpy_Q
    const centralPool = await getPool();

    const companyResult = await centralPool
      .request()
      .execute("dbo.A_SP_GET_SALES_ALERT_DATABASES");

    const companies = companyResult.recordset || [];

    console.log(
      `[Sales Alerts] Processing ${companies.length} databases`
    );

    const today = new Date().toLocaleDateString("en-CA", {
      timeZone: "Asia/Kolkata",
    });

    for (const company of companies) {
      const databaseName = String(
        company.DatabaseName || ""
      ).trim();

      if (!databaseName) continue;

      // Validate against the configured company list.
      // Never accept a database name from a public request.
      try {
        console.log(
          `[Sales Alerts] Checking ${databaseName}`
        );

        const companyPool = await getPool(databaseName);

        const performanceResult = await companyPool
          .request()
          .input(
            "DashboardDate",
            sql.Date,
            today
          )
          .execute(
            "dbo.A_SP_GET_SALESPERSON_SALES_ALERTS"
          );

        const salespeople = performanceResult.recordset || [];

        for (const person of salespeople) {
          const userId = String(person.UserID || "").trim();

          if (!userId) continue;

          const warnings = [];

          if (Number(person.MTDAlert) === 1) {
            warnings.push(
              `Monthly sales are below the previous month-to-date. ` +
              `Current: ${Number(person.CurrentMTD).toFixed(2)}, ` +
              `Previous: ${Number(person.PreviousMTD).toFixed(2)}.`
            );
          }

          if (Number(person.QTDAlert) === 1) {
            warnings.push(
              `Quarterly sales are below the previous quarter-to-date. ` +
              `Current: ${Number(person.CurrentQTD).toFixed(2)}, ` +
              `Previous: ${Number(person.PreviousQTD).toFixed(2)}.`
            );
          }

          if (Number(person.YTDAlert) === 1) {
            warnings.push(
              `Financial-year sales are below the previous year-to-date. ` +
              `Current: ${Number(person.CurrentYTD).toFixed(2)}, ` +
              `Previous: ${Number(person.PreviousYTD).toFixed(2)}.`
            );
          }

          if (warnings.length === 0) continue;

          const title = "Sales Performance Alert";
          const message =
            `Hello ${person.SalesPerson},\n\n` +
            warnings.join("\n\n") +
            "\n\nPlease review your sales performance.";

          const referenceId =
            `SALES_ALERT_${today.replace(/-/g, "")}_${userId}`;

          // Claim this salesperson's daily alert centrally.
          const claimResult = await centralPool
            .request()
            .input("ACTION", sql.VarChar(20), "CLAIM")
            .input(
              "DATABASENAME",
              sql.NVarChar(128),
              databaseName
            )
            .input("USERID", sql.NVarChar(100), userId)
            .input("ALERTDATE", sql.Date, today)
            .input(
              "ALERTMESSAGE",
              sql.NVarChar(sql.MAX),
              message
            )
            .execute("dbo.A_SP_SALES_ALERT_LOG");

          if (Number(claimResult.recordset?.[0]?.Claimed) !== 1) {
            console.log(
              `[Sales Alerts] Already processed: ${databaseName}/${userId}`
            );
            continue;
          }

          try {
            // Save the in-app notification in the company database.
            await companyPool
              .request()
              .input("USERID", sql.NVarChar(100), userId)
              .input("TITLE", sql.NVarChar(200), title)
              .input("MESSAGE", sql.NVarChar(sql.MAX), message)
              .input(
                "REFERENCEID",
                sql.NVarChar(200),
                referenceId
              )
              .input(
                "DATABASENAME",
                sql.NVarChar(128),
                databaseName
              )
              .execute(
                "dbo.A_SP_SAVE_SALES_ALERT_NOTIFICATION"
              );

            // Device tokens are stored centrally in Cmpy_Q.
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

            await centralPool
              .request()
              .input("ACTION", sql.VarChar(20), "SENT")
              .input(
                "DATABASENAME",
                sql.NVarChar(128),
                databaseName
              )
              .input("USERID", sql.NVarChar(100), userId)
              .input("ALERTDATE", sql.Date, today)
              .execute("dbo.A_SP_SALES_ALERT_LOG");

            console.log(
              `[Sales Alerts] Completed ${databaseName}/${userId}; ` +
              `devices: ${tokens.length}`
            );
          } catch (error) {
            console.error(
              `[Sales Alerts] Failed for ${databaseName}/${userId}:`,
              error.message
            );

            await centralPool
              .request()
              .input("ACTION", sql.VarChar(20), "FAILED")
              .input(
                "DATABASENAME",
                sql.NVarChar(128),
                databaseName
              )
              .input("USERID", sql.NVarChar(100), userId)
              .input("ALERTDATE", sql.Date, today)
              .input(
                "ERRORMESSAGE",
                sql.NVarChar(sql.MAX),
                error.message
              )
              .execute("dbo.A_SP_SALES_ALERT_LOG");
          }
        }
      } catch (error) {
        // A single failed company must not stop other companies.
        console.error(
          `[Sales Alerts] Database ${databaseName} failed:`,
          error.message
        );
      }
    }
  }

  // Every day at 9:00 AM, India Standard Time.
  cron.schedule(
  "40 16 * * *",
  async () => {
    console.log(
      "Sales performance alert job started:",
      new Date().toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
      })
    );

    try {
      await runSalesPerformanceAlerts();
      console.log("Sales performance alert job completed.");
    } catch (error) {
      console.error("Sales performance alert job failed:", error);
    }
  },
  {
    timezone: "Asia/Kolkata",
  }
);

  console.log(
    "[Sales Alerts] Scheduler registered for 9:00 AM IST."
  );

  return { runSalesPerformanceAlerts };
}

module.exports = { startSalesPerformanceAlerts };
