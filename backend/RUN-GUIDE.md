# AlimOnline Common Backend (teeno group members ke liye same)
Base: Arooj wala backend (fypp/api/AlimNext.Api), 2026-12-31 ko final select hua.
Kal task mein teeno yehi backend apne PC par localhost chalayenge, taake change easy ho.

## Chahiye
- .NET SDK 10 (ya jo csproj mein TargetFramework hai)
- SQL Server (LocalDB / Express) + SSMS

## Steps (har member apne PC par)
1. database/sql-server-schema.sql ko SSMS mein run karo, database ban jayega.
   Agar purana database hai to database/upgrade-features.sql bhi run karo.
2. api/AlimNext.Api/appsettings.json mein DefaultConnection apne SQL Server ki lagao, maslan:
   Server=localhost;Database=AlimNextDb;Trusted_Connection=True;TrustServerCertificate=True
   (Database ka naam schema script wala hi rakho.)
3. Terminal: cd api/AlimNext.Api && dotnet run
4. Backend chalega: http://localhost:5233 (https: https://localhost:7055)
5. Frontend ki API base URL isi par set karo. CORS mein http://localhost:3000 allowed hai;
   agar frontend kisi aur port par hai to Program.cs ki CORS list mein wo port add karo.

## Routes (main)
api/auth (login/register), api/alims, api/appointments, api/service-requests,
api/quran, api/notifications, api/reviews, api/favorites, api/delegations,
api/alim-availability, api/users

## Note
- Email/SMTP settings khali hain, password reset email ke liye bharni hongi.
- Teeno members backend code mein change karein to pehle group mein bata dein,
  warna kal code mismatch ho jayega.
