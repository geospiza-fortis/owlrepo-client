import base from "./playwright.config.js";
const dir=process.env.SITE; const launchOptions={executablePath:process.env.CHROME};
export default {...base,testDir:dir+"/tests",outputDir:"/tmp/claude-1001/s/508044304983/scratchpad/design/pwout",reporter:"line",workers:4,retries:1,use:{...base.use,baseURL:"http://localhost:3160",launchOptions,trace:"off"},webServer:{command:"node build",cwd:dir,env:{PORT:"3160"},url:"http://localhost:3160",timeout:30000,reuseExistingServer:false}};
