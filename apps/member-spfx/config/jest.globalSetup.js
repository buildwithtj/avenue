// 1.17.14: the portal shows times in the device's zone (displayTimeZone). Pin the test "device" to the facility's zone so results do
// not depend on the developer's machine; workers inherit this environment. Tests for India and other zones mock the zone.
module.exports = async function () { process.env.TZ = 'America/New_York'; };
