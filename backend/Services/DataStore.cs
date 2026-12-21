using System.Text.Json;
using AlimOnlineBackend.Models;

namespace AlimOnlineBackend.Services;

public sealed class DataStore
{
    private readonly string _filePath;
    private readonly object _lock = new();

    public Database Database { get; private set; }

    public DataStore(IWebHostEnvironment env)
    {
        _filePath = Path.Combine(env.ContentRootPath, "data", "db.json");
        Directory.CreateDirectory(Path.GetDirectoryName(_filePath)!);
        Database = ReadDatabase();
    }

    private Database ReadDatabase()
    {
        lock (_lock)
        {
            if (!File.Exists(_filePath))
            {
                var db = new Database
                {
                    Users = new List<User>(),
                    Requests = new List<AlimRequest>(),
                    Appointments = new List<Appointment>(),
                    Availabilities = new List<Availability>(),
                };
                File.WriteAllText(_filePath, JsonSerializer.Serialize(db, new JsonSerializerOptions { WriteIndented = true }));
                return db;
            }

            var json = File.ReadAllText(_filePath);
            return JsonSerializer.Deserialize<Database>(json) ?? new Database();
        }
    }

    public void Save()
    {
        lock (_lock)
        {
            var json = JsonSerializer.Serialize(Database, new JsonSerializerOptions { WriteIndented = true });
            File.WriteAllText(_filePath, json);
        }
    }
}
