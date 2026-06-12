/* eslint-disable @typescript-eslint/no-unsafe-call */
/* eslint-disable @typescript-eslint/no-unsafe-member-access */
/* eslint-disable @typescript-eslint/no-unsafe-assignment */
export async function handleWeatherQuery(args: any): Promise<string> {
  const { city } = args;
  //   心知天气 api
  const KEY = 'SZS3wVtR5cf5HWC9o';
  const response: any = await fetch(
    `https://api.seniverse.com/v3/weather/daily.json?key=${KEY}&location=${city}&days=1`,
  );
  const data = await response.json();
  console.error('🚀 天气信息', data, city);
  if (!data) {
    return `暂不支持查询 ${city} 的天气`;
  }
  const daily: any[] = data.results[0].daily || [];
  console.error('🚀 ~ handleWeatherQuery ~ daily:', data);
  const content = daily
    .map(
      (item) =>
        `${item.date} 天气预报：白天${item.text_day}，夜间${item.text_night}。气温 ${item.low}℃ ~ ${item.high}℃，${item.wind_direction}风${item.wind_scale}级，相对湿度 ${item.humidity}%。`,
    )
    .join('\n\n');

  return `${city}实时天气：${content}`;
}
