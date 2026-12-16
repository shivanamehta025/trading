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
    // Central database: Cmpy_Q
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

      try {
        console.log(
          `[Sales Alerts] Checking ${databaseName}`
        );

        const companyPool = await getPool(databaseName);

        const performanceResult = await companyPool
          .request()
          .input("DashboardDate", sql.Date, today)
          .execute("dbo.A_SP_GET_SALESPERSON_SALES_ALERTS");

        const salespeople = performanceResult.recordset || [];

        for (const person of salespeople) {
          const userId = String(person.UserID || "").trim();

          if (!userId) continue;

          // Only alert users whose current month-to-date sales
          // are greater than zero.
          const currentMTD = Number(person.CurrentMTD);

          if (!Number.isFinite(currentMTD) || currentMTD <= 0) {
            console.log(
              `[Sales Alerts] Skipped ${databaseName}/${userId}: ` +
              `Current MTD sales are ${person.CurrentMTD}`
            );
            continue;
          }

          // SQL stored procedure supplies the amounts formatted
          // in Lac/Cr through AlertMessage.
          const alertMessage = String(
            person.AlertMessage || ""
          ).trim();

          if (!alertMessage) {
            console.warn(
              `[Sales Alerts] Skipped ${databaseName}/${userId}: ` +
              "AlertMessage is empty."
            );
            continue;
          }

          const title = "Sales Performance Alert";

          const message =
            `Hello ${person.SalesPerson || userId},\n\n` +
            alertMessage;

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

          if (
            Number(claimResult.recordset?.[0]?.Claimed) !== 1
          ) {
            console.log(
              `[Sales Alerts] Already processed: ` +
              `${databaseName}/${userId}`
            );
            continue;
          }

          try {
            // Save in-app notification in the company database.
            await companyPool
              .request()
              .input("USERID", sql.NVarChar(100), userId)
              .input("TITLE", sql.NVarChar(200), title)
              .input(
                "MESSAGE",
                sql.NVarChar(sql.MAX),
                message
              )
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

  // TEST: Every day at 4:40 PM IST.
  // Change to "0 9 * * *" when ready for the 9 AM schedule.
 /*  cron.schedule(
    "15 12 * * *",
    async () => {
      console.log(
        "[Sales Alerts] Job started:",
        new Date().toLocaleString("en-IN", {
          timeZone: "Asia/Kolkata",
        })
      );

      try {
        await runSalesPerformanceAlerts();
        console.log("[Sales Alerts] Job completed.");
      } catch (error) {
        console.error(
          "[Sales Alerts] Job failed:",
          error
        );
      }
    },
    {
      timezone: "Asia/Kolkata",
    }
  );

  console.log(
    "[Sales Alerts] Scheduler registered for 4:40 PM IST."
  ); */

  return { runSalesPerformanceAlerts };
}

module.exports = { startSalesPerformanceAlerts };